import { expect, test, vi } from 'vitest';
import { watchHiddenTurn } from '@/adapters/web/hiddenTurn';

test('비활성 상태에서만 지연을 알리고 응답 갱신, 탭 열기, 종료 시 타이머를 정리한다', () => {
  vi.useFakeTimers();
  try {
    const page = Object.assign(new EventTarget(), { hidden: false });
    const notify = vi.fn();
    const hint = watchHiddenTurn(page as Document, notify);
    vi.advanceTimersByTime(12000);
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(9000);
    hint.restart();
    vi.advanceTimersByTime(9999);
    expect(notify).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(notify).toHaveBeenLastCalledWith(true);
    hint.restart();
    expect(notify).toHaveBeenLastCalledWith(false);
    vi.advanceTimersByTime(10000);
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(notify.mock.calls).toEqual([[true], [false], [true], [false]]);
    page.hidden = true;
    hint.restart();
    hint.dispose();
    page.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(12000);
    expect(notify).toHaveBeenCalledTimes(4);
  } finally {
    vi.useRealTimers();
  }
});
