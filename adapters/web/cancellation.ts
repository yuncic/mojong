import { stopButton, visible, type Site } from './dom';

type Match = { question: HTMLElement; response?: HTMLElement };

// A click can precede both the user message and the site's stop control.
export function waitForCancellation(
  site: Site,
  match: () => Match | undefined,
  finish: (turn?: Match) => void,
) {
  let stoppedQuestion: HTMLElement | undefined;
  let stoppedAt: string | undefined;
  let stable: ReturnType<typeof setTimeout> | undefined;
  let lastText: string | undefined;
  const deadline = setTimeout(() => finish(), 30_000);

  function inspect() {
    const turn = match();
    const stop = stopButton();
    if (stop || !turn || (site.streamingSelector && visible(site.streamingSelector))) {
      clearTimeout(stable);
      stable = undefined;
      if (turn && stop && !stoppedQuestion && !stop.matches(':disabled,[aria-disabled=true]')) {
        stoppedQuestion = turn.question;
        stoppedAt = location.pathname;
        stop.click();
      }
      return;
    }
    if (stoppedQuestion && stoppedQuestion !== turn.question && stoppedAt !== location.pathname)
      return;
    if (!stoppedQuestion && !(turn.response && site.hasCompleted(turn.response))) return;
    const text = turn.response?.innerText;
    if (stable && text === lastText) return;
    clearTimeout(stable);
    lastText = text;
    stable = setTimeout(() => {
      const current = match();
      if (
        current &&
        current.response?.innerText === text &&
        !stopButton() &&
        !(site.streamingSelector && visible(site.streamingSelector)) &&
        (!stoppedAt || stoppedAt === location.pathname || stoppedQuestion === current.question)
      ) {
        finish(current);
      }
    }, site.settleDelay ?? 600);
  }

  function dispose() {
    clearTimeout(deadline);
    clearTimeout(stable);
  }

  return { inspect, dispose };
}
