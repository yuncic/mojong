import { revealStalledTab } from '@/features/chat/background/tabRefresh';
import { createHistoryWriter, readHistory } from '@/features/chat/background/history';
import type { Browser } from 'wxt/browser';
import { createSession, type ChatTab } from '@/features/chat/background/session';
import { createTabLauncher } from '@/features/chat/openTab';
import {
  identify,
  panelMessage,
  reply,
  type Member,
  type Room,
  type SubmissionReceipt,
} from '@/shared/protocol';
import { webMembers } from '@/shared/webSites';

type Port = Browser.runtime.Port;

export default defineBackground(() => {
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  const panels = new Set<Port>();
  const save = createHistoryWriter();
  const session = createSession(publish, (history) => {
    void save(history).catch(() => console.warn('대화 기록 저장 실패'));
  });
  const ready = readHistory()
    .then((history) => {
      if (history) session.restore(history);
    })
    .catch(() => console.warn('대화 기록 복구 실패'));

  // Bind ports synchronously on wake-up, then process their events in arrival order.
  const launcher = createTabLauncher(session.render);
  let latest: Room | undefined;

  function publish(room: Room) {
    latest = {
      ...room,
      opening: webMembers.filter(launcher.connecting),
      checkTab: webMembers.filter(launcher.slow),
    };
    for (const panel of panels) {
      try {
        panel.postMessage(latest);
      } catch {
        panels.delete(panel);
      }
    }
  }

  function connectTab(member: Member, port: Port) {
    const connection: ChatTab = {
      id: port.sender?.tab?.id,
      supportsImages: port.sender?.url?.startsWith('https:'),
      waitsForStop: port.sender?.url?.startsWith('https://'),
      send: (message) => port.postMessage(message),
    };
    void ready.then(() => session.connect(member, connection));
    port.onDisconnect.addListener(() => void ready.then(() => session.disconnect(connection)));
    port.onMessage.addListener(async (raw) => {
      await ready;
      const parsed = reply.safeParse(raw);
      if (!parsed.success) return;
      const event = parsed.data;
      if (event.type === 'status') launcher.status(member, connection.id);
      session.receive(connection, event);
    });
  }

  function connectPanel(port: Port) {
    void ready.then(() => {
      panels.add(port);
      session.render();
    });
    port.onDisconnect.addListener(async () => {
      await ready;
      panels.delete(port);
      if (panels.size === 0) session.closeRoom();
    });
    port.onMessage.addListener(async (raw) => {
      await ready;
      const parsed = panelMessage.safeParse(raw);
      if (!parsed.success) return;
      const event = parsed.data;
      if (event.type === 'submit') {
        const accepted = session.dispatch(event.command);
        try {
          port.postMessage({
            type: 'receipt',
            requestId: event.requestId,
            accepted,
          } satisfies SubmissionReceipt);
        } catch {
          panels.delete(port);
        }
        return;
      }
      if (event.type === 'ping') {
        port.postMessage(latest);
        return;
      }
      if (event.type === 'revealStalledTab') {
        const targetId = session.refreshTarget(event.id);
        if (targetId === undefined || latest?.stalledTurnId !== event.id) return;
        const senderId = port.sender?.tab?.id;
        if (senderId !== undefined && senderId !== event.roomId) return;
        void revealStalledTab(
          event.roomId,
          targetId,
          () => session.claimRefresh(event.id, targetId),
          () => panels.has(port),
        ).catch(() => session.notify('지연된 AI 탭을 직접 확인해 주세요.'));
        return;
      }
      if (event.type === 'openTab') {
        if (import.meta.env.MODE !== 'guest') return;
        const existing = session.select(event.member)?.id;
        const source = port.sender?.tab;
        void launcher.open(event.member, existing, source?.windowId).catch(() => {
          session.notify('AI 탭을 열지 못했어요. 다시 시도해 주세요.');
        });
        return;
      }
      session.dispatch(event);
    });
  }

  browser.runtime.onConnect.addListener((port) => {
    const sender = port.sender;
    if (port.name === 'lab') {
      const member = identify(sender?.url);
      if (member && sender?.tab && sender.frameId === 0) connectTab(member, port);
      return;
    }
    if (port.name !== 'panel') return;
    const panelUrl = browser.runtime.getURL('/sidepanel.html');
    const chatUrl = browser.runtime.getURL('/chat.html');
    if (sender?.url === panelUrl || sender?.url === chatUrl) connectPanel(port);
  });
});
