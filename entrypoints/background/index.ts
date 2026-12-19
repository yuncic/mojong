import { command, members, reply, sites, labels, type Member, type Room } from '@/shared/protocol';
import { accept, next, start, type Turn } from '@/features/chat/turn';
import type { Browser } from 'wxt/browser';

export default defineBackground(() => {
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  const tabs = new Map<Member, Browser.runtime.Port>();
  const panels = new Set<Browser.runtime.Port>();
  const state: Room = { peers: {}, rows: [], busy: false, notice: '' };
  let current: Turn | undefined;
  let timeout: ReturnType<typeof setTimeout>;
  function render() {
    state.busy = !!current;
    for (const panel of panels) {
      panel.postMessage(state);
    }
  }
  function end(message: string) {
    const old = current;
    if (old && !old.answer) {
      state.rows.at(-1)!.text = message;
    }
    current = undefined;
    clearTimeout(timeout);
    state.notice = message;
    if (old) {
      tabs.get(old.member)?.postMessage({ type: 'cancel', id: old.id });
    }
    render();
  }
  function run(turn: Turn) {
    const port = tabs.get(turn.member);
    const peer = state.peers[turn.member];
    if (!port || !peer?.ready) {
      end('참여 탭을 확인해 주세요.');
      return;
    }
    current = turn;
    state.notice = '';
    state.rows.push({ name: `@${turn.member}  ${peer.model}`, text: '' });
    timeout = setTimeout(() => end('응답 시간이 초과됐어요.'), 120000);
    port.postMessage({ type: 'start', id: turn.id, prompt: turn.prompt });
    render();
  }
  function listen(member: Member, port: Browser.runtime.Port) {
    if (tabs.has(member)) {
      return;
    }
    tabs.set(member, port);
    port.onDisconnect.addListener(() => {
      tabs.delete(member);
      delete state.peers[member];
      if (current?.member === member || current?.follow) {
        end('참여 탭 연결이 끊겼어요.');
      }
      render();
    });
    port.onMessage.addListener((raw) => {
      const parsed = reply.safeParse(raw);
      if (!parsed.success) {
        return;
      }
      const event = parsed.data;
      if (event.type === 'status') {
        const model = labels[event.model];
        const prior = state.peers[member];
        state.peers[member] = { model, ready: event.ready, error: event.error };
        if (
          current &&
          (current.member === member || current.follow) &&
          (!event.ready || prior?.model !== model)
        ) {
          end('참여 탭의 상태가 변경됐어요.');
        }
        render();
        return;
      }
      if (!current || !accept(current, member, event.id)) {
        return;
      }
      if (event.type === 'failed') {
        end('모델 실행 실패');
        return;
      }
      if (event.type === 'delta') {
        if (current.answer.length + event.text.length > 3500) {
          end('응답 길이 제한을 넘었어요.');
          return;
        }
        current.answer += event.text;
        state.rows.at(-1)!.text = current.answer;
        render();
        return;
      }
      clearTimeout(timeout);
      const finished = current;
      current = undefined;
      const following = next(finished);
      if (following) {
        run(following);
      } else {
        end(finished.answer.trim() ? '완료' : '빈 응답');
      }
    });
  }
  let opening = false;
  async function openTabs() {
    if (opening) {
      return;
    }
    opening = true;
    try {
      for (const member of members) {
        if (!tabs.has(member)) {
          await browser.tabs.create({ url: sites[member], active: false });
        }
      }
    } finally {
      opening = false;
    }
  }
  browser.runtime.onConnect.addListener((port) => {
    if (port.name === 'lab') {
      const member = members.find((m) => sites[m] === port.sender?.url);
      if (member && port.sender?.tab && port.sender.frameId === 0) {
        listen(member, port);
      }
      return;
    }
    if (port.name !== 'panel' || port.sender?.url !== browser.runtime.getURL('/sidepanel.html')) {
      return;
    }
    panels.add(port);
    port.onDisconnect.addListener(() => {
      panels.delete(port);
      if (!panels.size && current) {
        end('패널을 닫아 중단했어요.');
      }
    });
    render();
    port.onMessage.addListener((raw) => {
      const parsed = command.safeParse(raw);
      if (!parsed.success) {
        return;
      }
      const event = parsed.data;
      if (event.type === 'stop') {
        if (current) {
          end('중단됨');
        }
        return;
      }
      if (current) {
        return;
      }
      if (event.type === 'open') {
        void openTabs().catch(() => end('탭 열기 실패'));
        return;
      }
      const member = event.message[1] as Member;
      if (
        !state.peers[member]?.ready ||
        (event.follow && !members.every((m) => state.peers[m]?.ready))
      ) {
        end('선택한 탭을 먼저 연결해 주세요.');
        return;
      }
      state.rows = state.rows.slice(-27);
      state.rows.push({ name: '나', text: event.message });
      run(start(member, event.message.slice(2).trim(), event.follow));
    });
  });
});
