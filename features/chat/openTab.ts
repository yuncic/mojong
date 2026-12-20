import { webSites, type WebMember } from '@/shared/webSites';

type PendingTab = {
  id?: number;
  windowId?: number;
  returnTo?: number;
  timer?: ReturnType<typeof setTimeout>;
  slow?: boolean;
};

// Only switch back if the user is still on the Muse tab opened from this room.
async function returnToRoom({ id, returnTo, windowId }: PendingTab) {
  if (id === undefined || returnTo === undefined || windowId === undefined) return;
  const room = await browser.tabs.get(returnTo);
  if (room.windowId !== windowId || room.url !== browser.runtime.getURL('/chat.html')) return;
  const [active] = await browser.tabs.query({ active: true, windowId });
  if (active?.id === id) await browser.tabs.update(returnTo, { active: true });
}

export function createTabLauncher(render: () => void) {
  const pending = new Map<WebMember, PendingTab>();
  function clear(member: WebMember) {
    clearTimeout(pending.get(member)?.timer);
    pending.delete(member);
  }
  browser.tabs.onActivated.addListener(({ tabId, windowId }) => {
    const muse = pending.get('D');
    if (muse?.id !== undefined && muse.windowId === windowId && muse.id !== tabId)
      delete muse.returnTo;
  });
  browser.tabs.onRemoved.addListener((id) => {
    for (const [member, tab] of pending) {
      if (tab.id !== id) continue;
      clear(member);
      render();
    }
  });
  return {
    slow(member: WebMember) {
      return pending.get(member)?.slow;
    },
    connecting(member: WebMember) {
      const tab = pending.get(member);
      return tab && !tab.slow;
    },
    status(member: WebMember, id: number | undefined, ready: boolean, error?: string) {
      const tab = pending.get(member);
      if (!tab || id === undefined || tab.id !== id) return;
      if (member === 'D' && !ready && error === '입력창 대기') return;
      clear(member);
      // Either tab may have closed while its status was in flight.
      if (ready && tab.returnTo !== undefined) void returnToRoom(tab).catch(() => undefined);
    },
    async open(member: WebMember, existing?: number, windowId?: number, roomId?: number) {
      const entry = pending.get(member);
      const id = existing ?? entry?.id;
      if (id !== undefined) {
        const tab = await browser.tabs.update(id, { active: true });
        if (tab) await browser.windows.update(tab.windowId, { focused: true });
        return;
      }
      if (entry) return;
      const launch: PendingTab = {};
      pending.set(member, launch);
      render();
      try {
        // Muse may defer mounting its composer in a background tab.
        const activate = member === 'D' && roomId !== undefined;
        const tab = await browser.tabs.create({
          url: webSites[member],
          active: activate,
          windowId,
        });
        if (tab.id === undefined) throw new Error('탭을 열지 못했어요.');
        launch.id = tab.id;
        launch.windowId = tab.windowId;
        if (activate) launch.returnTo = roomId;
        launch.timer = setTimeout(() => {
          delete launch.returnTo;
          launch.slow = true;
          render();
        }, 12000);
      } catch (error) {
        clear(member);
        throw error;
      }
    },
  };
}
