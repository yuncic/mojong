const hintDelayMs = 10_000;

// A delay is never a completion signal.
export function watchHiddenTurn(page: Document, notify: (delayed: boolean) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let delayed = false;

  function schedule(delay: number) {
    clearTimeout(timer);
    if (delayed) {
      delayed = false;
      notify(false);
    }
    if (!page.hidden) return;
    timer = setTimeout(() => {
      if (!page.hidden) return;
      delayed = true;
      notify(true);
    }, delay);
  }

  function restart() {
    schedule(hintDelayMs);
  }

  page.addEventListener('visibilitychange', restart);
  restart();
  return {
    restart,
    schedule,
    dispose() {
      clearTimeout(timer);
      page.removeEventListener('visibilitychange', restart);
    },
  };
}

// 레이아웃만 바뀌면 MutationObserver가 호출되지 않는다. 재검사는 완료 신호를 대신하지 않는다.
export function recheckHiddenResponse(page: Document, inspect: () => void) {
  let timer: ReturnType<typeof setInterval> | undefined;
  function updateTimer() {
    clearInterval(timer);
    if (page.hidden) timer = setInterval(inspect, 2000);
  }
  function onVisibilityChange() {
    updateTimer();
    inspect();
  }
  page.addEventListener('visibilitychange', onVisibilityChange);
  updateTimer();
  return () => {
    page.removeEventListener('visibilitychange', onVisibilityChange);
    clearInterval(timer);
  };
}
