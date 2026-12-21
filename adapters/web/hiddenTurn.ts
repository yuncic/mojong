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
