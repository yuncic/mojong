import { afterEach, expect, test, vi } from 'vitest';
import { revealStalledTab } from '@/features/chat/background/tabRefresh';

const controls = vi.hoisted(() => {
  let active = 1;
  const changes = new Set<(event: { tabId: number; windowId: number }) => void>();
  const update = vi.fn(async (id: number) => {
    active = id;
    for (const listener of changes) listener({ tabId: id, windowId: 10 });
  });
  const browser = {
    tabs: {
      get: async () => ({ active: false, windowId: 10 }),
      update,
      onActivated: {
        addListener: changes.add.bind(changes),
        removeListener: changes.delete.bind(changes),
      },
    },
    windows: {
      onFocusChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      get: async () => ({
        focused: true,
        tabs: [1, 2, 3].map((id) => ({ id, active: active === id })),
      }),
    },
  };
  return {
    browser,
    update,
    changes,
    reset: () => {
      active = 1;
    },
  };
});

vi.mock('wxt/browser', () => ({ browser: controls.browser }));

afterEach(() => {
  vi.useRealTimers();
  controls.reset();
  vi.clearAllMocks();
  expect(controls.changes.size).toBe(0);
});

test('모종이 선택되지 않았다면 Claude로 전환하지 않는다', async () => {
  await controls.update(3);
  const claim = vi.fn(() => true);
  await revealStalledTab(1, 2, claim, () => true);
  expect(claim).not.toHaveBeenCalled();
  expect(controls.update).toHaveBeenCalledTimes(1);
});

test('전환 도중 다른 탭을 선택했다가 Claude로 돌아와도 모종으로 끌어오지 않는다', async () => {
  vi.useFakeTimers();
  const pending = revealStalledTab(
    1,
    2,
    () => true,
    () => true,
  );
  await vi.advanceTimersByTimeAsync(100);
  expect(controls.update).toHaveBeenCalledWith(2, { active: true });
  await controls.update(3);
  await controls.update(2);
  await vi.runAllTimersAsync();
  await pending;
  expect(controls.update).toHaveBeenCalledTimes(3);
});

test('별도 조작이 없으면 Claude를 표시한 뒤 원래 탭으로 돌아온다', async () => {
  vi.useFakeTimers();
  const pending = revealStalledTab(
    1,
    2,
    () => true,
    () => true,
  );
  await vi.runAllTimersAsync();
  await pending;
  expect(controls.update.mock.calls.map(([id]) => id)).toEqual([2, 1]);
});
