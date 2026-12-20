// 창에 열린 패널은 유지하고, 전체 화면은 다른 창에서만 재사용한다.
export function openRoom() {
  return navigator.locks.request('mojong-room-window', async () => {
    const url = browser.runtime.getURL('/chat.html');
    const source = await browser.windows.getCurrent();
    const rooms = await browser.runtime.getContexts({ documentUrls: [url] });
    const room = rooms.find((context) => context.windowId !== source.id && context.tabId >= 0);
    if (room) {
      try {
        await browser.tabs.update(room.tabId, { active: true });
        await browser.windows.update(room.windowId, { focused: true });
        return;
      } catch {
        // 창을 찾은 직후 닫힌 경우 새 창으로 연다.
      }
    }
    await browser.windows.create({ url, type: 'normal', state: 'maximized', focused: true });
  });
}
