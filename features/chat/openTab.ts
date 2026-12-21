import { webSites, type WebMember } from '@/shared/webSites';

type PendingTab = {
  id?: number;
  timer?: ReturnType<typeof setTimeout>;
  slow?: boolean;
};

export function createTabLauncher(render: () => void) {
  const pending = new Map<WebMember, PendingTab>();
  function clear(member: WebMember) {
    clearTimeout(pending.get(member)?.timer);
    pending.delete(member);
  }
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
    status(member: WebMember, id: number | undefined) {
      const tab = pending.get(member);
      if (!tab || id === undefined || tab.id !== id) return;
      clear(member);
    },
    async open(member: WebMember, existing?: number, windowId?: number) {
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
        const tab = await browser.tabs.create({
          url: webSites[member],
          active: false,
          windowId,
        });
        if (tab.id === undefined) throw new Error('탭을 열지 못했어요.');
        launch.id = tab.id;
        launch.timer = setTimeout(() => {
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
