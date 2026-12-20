import type { Browser } from 'wxt/browser';
import { createSession, type ChatTab } from '@/features/chat/background/session';
import { createTabLauncher } from '@/features/chat/openTab';
import { command, identify, reply, type Member, type Room } from '@/shared/protocol';
import { webMembers } from '@/shared/webSites';

type Port = Browser.runtime.Port;

export default defineBackground(() => {
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  const panels = new Set<Port>();
  const session = createSession(publish);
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
      waitsForStop: port.sender?.url?.startsWith('https://'),
      send: (message) => port.postMessage(message),
    };
    session.connect(member, connection);
    port.onDisconnect.addListener(() => session.disconnect(connection));
    port.onMessage.addListener((raw) => {
      const parsed = reply.safeParse(raw);
      if (!parsed.success) return;
      const event = parsed.data;
      if (event.type === 'status') launcher.status(member, connection.id, event.ready, event.error);
      session.receive(connection, event);
    });
  }

  function connectPanel(port: Port) {
    panels.add(port);
    port.onDisconnect.addListener(() => {
      panels.delete(port);
      if (panels.size === 0) session.stopAll('모든 채팅 화면을 닫아 중단했어요.');
    });
    session.render();
    port.onMessage.addListener((raw) => {
      const parsed = command.safeParse(raw);
      if (!parsed.success) return;
      const event = parsed.data;
      if (event.type === 'ping') {
        port.postMessage(latest);
        return;
      }
      if (event.type === 'openTab') {
        if (import.meta.env.MODE !== 'guest') return;
        const existing = session.select(event.member)?.id;
        const source = port.sender?.tab;
        void launcher.open(event.member, existing, source?.windowId, source?.id).catch(() => {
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
