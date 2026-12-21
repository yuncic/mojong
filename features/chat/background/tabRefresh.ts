// Only the focused room can request this, and it can only reveal its own stalled turn.
export async function revealStalledTab(
  roomId: number,
  targetId: number,
  claim: () => { confirm(): void; release(): void } | undefined,
  isRoom: () => boolean,
) {
  const target = await browser.tabs.get(targetId);
  if (target.active || target.discarded || targetId === roomId) return;
  const windowId = target.windowId;
  let interrupted = false;
  function trackTab(event: { windowId: number; tabId: number }) {
    if (event.windowId === windowId && event.tabId !== targetId) interrupted = true;
  }
  function trackWindow(id: number) {
    if (id !== windowId) interrupted = true;
  }
  browser.tabs.onActivated.addListener(trackTab);
  browser.windows.onFocusChanged.addListener(trackWindow);
  try {
    const window = await browser.windows.get(windowId, { populate: true });
    const current = window.tabs?.find((tab) => tab.active);
    if (!window.focused || current?.id !== roomId || interrupted || !isRoom()) return;
    const attempt = claim();
    if (!attempt) return;
    try {
      await browser.tabs.update(targetId, { active: true });
    } catch (error) {
      attempt.release();
      throw error;
    }
    attempt.confirm();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const after = await browser.windows.get(windowId, { populate: true });
    const original = after.tabs?.find((tab) => tab.id === roomId);
    if (!original || !after.focused || interrupted || !isRoom()) return;
    if (after.tabs?.some((tab) => tab.active && tab.id === targetId)) {
      await browser.tabs.update(roomId, { active: true });
    }
  } finally {
    browser.tabs.onActivated.removeListener(trackTab);
    browser.windows.onFocusChanged.removeListener(trackWindow);
  }
}
