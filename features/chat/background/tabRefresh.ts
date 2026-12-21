async function checkActive(tabId: number) {
  try {
    return (await browser.tabs.get(tabId)).active;
  } catch {
    // A missing observation is not evidence that we should restore focus.
    return undefined;
  }
}

async function activateAndCheckTransition(tabId: number, windowId: number) {
  // Queue both reads alongside the update. Waiting for the update first would
  // also count a later manual selection as our own activation.
  const before = checkActive(tabId);
  const activation = browser.tabs.update(tabId, { active: true });
  const after = checkActive(tabId);
  const [wasActive, updatedTab, isActive] = await Promise.all([before, activation, after]);
  return (
    wasActive === false &&
    updatedTab?.id === tabId &&
    updatedTab.windowId === windowId &&
    updatedTab.active === true &&
    isActive === true
  );
}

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
  let expectingActivation = false;
  function trackTab(event: { windowId: number; tabId: number }) {
    if (event.windowId !== windowId) return;
    if (!expectingActivation || event.tabId !== targetId) interrupted = true;
    expectingActivation = false;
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
    let transitioned: boolean;
    try {
      expectingActivation = true;
      transitioned = await activateAndCheckTransition(targetId, windowId);
    } catch (error) {
      attempt.release();
      throw error;
    }
    if (interrupted || expectingActivation || !transitioned || !isRoom()) {
      attempt.release();
      return;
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
