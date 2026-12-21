import { afterEach, expect, test, vi } from 'vitest';
import { revealStalledTab } from '@/features/chat/background/tabRefresh';

const controls = vi.hoisted(() => {
  let active = 1;
  const changes = new Set<(event: { tabId: number; windowId: number }) => void>();
  function select(id: number) {
    active = id;
    for (const listener of changes) listener({ tabId: id, windowId: 10 });
    return { id, windowId: 10, active: true };
  }
  const update = vi.fn(async (id: number) => select(id));
  const browser = {
    tabs: {
      get: async (id: number) => ({ active: active === id, windowId: 10 }),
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
    select,
    update,
    changes,
    reset: () => {
      active = 1;
    },
  };
});

vi.mock('wxt/browser', () => ({ browser: controls.browser }));

function createAttempt() {
  return { confirm: vi.fn(), release: vi.fn() };
}

afterEach(() => {
  vi.useRealTimers();
  controls.reset();
  vi.clearAllMocks();
  expect(controls.changes.size).toBe(0);
});

test('모종이 선택되지 않았다면 Claude로 전환하지 않는다', async () => {
  await controls.update(3);
  const claim = vi.fn(createAttempt);
  await revealStalledTab(1, 2, claim, () => true);
  expect(claim).not.toHaveBeenCalled();
  expect(controls.update).toHaveBeenCalledTimes(1);
});

test('전환 도중 다른 탭을 선택했다가 Claude로 돌아와도 모종으로 끌어오지 않는다', async () => {
  vi.useFakeTimers();
  const pending = revealStalledTab(1, 2, createAttempt, () => true);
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
  const pending = revealStalledTab(1, 2, createAttempt, () => true);
  await vi.runAllTimersAsync();
  await pending;
  expect(controls.update.mock.calls.map(([id]) => id)).toEqual([2, 1]);
});

test('전환 요청이 지연된 사이 사용자가 Claude를 직접 선택하면 그대로 둔다', async () => {
  vi.useFakeTimers();
  const attempt = createAttempt();
  let finishUpdate: () => void = () => {};
  controls.update.mockImplementationOnce(
    () =>
      new Promise<ReturnType<typeof controls.select>>((resolve) => {
        finishUpdate = () => resolve({ id: 2, active: true, windowId: 10 });
      }),
  );
  const pending = revealStalledTab(
    1,
    2,
    () => attempt,
    () => true,
  );
  await vi.advanceTimersByTimeAsync(100);
  expect(controls.update).toHaveBeenCalledTimes(1);
  controls.select(2);
  finishUpdate();
  await vi.runAllTimersAsync();
  await pending;
  expect(controls.update).toHaveBeenCalledTimes(1);
  expect(attempt.confirm).not.toHaveBeenCalled();
  expect(attempt.release).toHaveBeenCalledTimes(1);
});

test('조회와 활성화 이벤트가 정상이어도 전환 결과가 비활성이면 예약을 해제한다', async () => {
  vi.useFakeTimers();
  const attempt = createAttempt();
  controls.update.mockImplementationOnce(async (id) => ({ ...controls.select(id), active: false }));
  const pending = revealStalledTab(
    1,
    2,
    () => attempt,
    () => true,
  );
  await vi.runAllTimersAsync();
  await pending;
  expect(attempt.confirm).not.toHaveBeenCalled();
  expect(attempt.release).toHaveBeenCalledTimes(1);
  expect(controls.update).toHaveBeenCalledTimes(1);
});

test('전환 처리 중 사용자가 다른 탭을 선택하면 성공으로 확정하지 않는다', async () => {
  const attempt = createAttempt();
  controls.update.mockImplementationOnce(async (id) => {
    const activated = controls.select(id);
    await Promise.resolve();
    controls.select(3);
    return activated;
  });
  await revealStalledTab(
    1,
    2,
    () => attempt,
    () => true,
  );
  expect(attempt.confirm).not.toHaveBeenCalled();
  expect(attempt.release).toHaveBeenCalledTimes(1);
});

test('Claude 활성화 이벤트가 다시 오면 자동 복귀하지 않는다', async () => {
  vi.useFakeTimers();
  const pending = revealStalledTab(1, 2, createAttempt, () => true);
  await vi.advanceTimersByTimeAsync(100);
  await controls.update(2);
  await vi.runAllTimersAsync();
  await pending;
  expect(controls.update.mock.calls.map(([id]) => id)).toEqual([2, 2]);
});

test('Claude 전환에 실패하면 예약을 해제하고 다음 요청에서 다시 시도한다', async () => {
  vi.useFakeTimers();
  const first = createAttempt();
  controls.update.mockRejectedValueOnce(new Error('전환 실패'));
  await expect(
    revealStalledTab(
      1,
      2,
      () => first,
      () => true,
    ),
  ).rejects.toThrow('전환 실패');
  expect(first.release).toHaveBeenCalledTimes(1);
  expect(first.confirm).not.toHaveBeenCalled();
  expect(controls.changes.size).toBe(0);
  const retry = createAttempt();
  const pending = revealStalledTab(
    1,
    2,
    () => retry,
    () => true,
  );
  await vi.runAllTimersAsync();
  await pending;
  expect(retry.confirm).toHaveBeenCalledTimes(1);
  expect(controls.update.mock.calls.map(([id]) => id)).toEqual([2, 2, 1]);
});

test('모종으로 복귀할 때만 실패하면 이미 표시한 Claude 탭을 다시 열지 않는다', async () => {
  vi.useFakeTimers();
  const attempt = createAttempt();
  const pending = revealStalledTab(
    1,
    2,
    () => attempt,
    () => true,
  );
  await vi.advanceTimersByTimeAsync(100);
  expect(attempt.confirm).toHaveBeenCalledTimes(1);
  controls.update.mockRejectedValueOnce(new Error('복귀 실패'));
  const result = expect(pending).rejects.toThrow('복귀 실패');
  await vi.runAllTimersAsync();
  await result;
  expect(attempt.release).not.toHaveBeenCalled();
});
