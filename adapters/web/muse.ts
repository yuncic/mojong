import type { Site } from './dom';
function messageRows() {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-message-id][data-message-role]'));
}
function captureRows() {
  const existing = new Set(messageRows().map((row) => row.dataset.messageId));
  function isNew(node: HTMLElement) {
    const id = node.closest('[data-message-id]')?.getAttribute('data-message-id');
    return Boolean(id && !existing.has(id));
  }
  return {
    isNewQuestion: isNew,
    isNewResponse(response: HTMLElement, question: HTMLElement) {
      const lastQuestion = messageRows()
        .filter((row) => row.dataset.messageRole === 'user')
        .at(-1);
      return isNew(response) && lastQuestion === question.closest('[data-message-id]');
    },
  };
}
const streamingSelector = '[data-hatch-markdown-streaming="true"]';
export const muse: Site = {
  model: 'muse',
  editor: '[data-hatch-composer-root] textarea',
  question: '[data-message-role="user"] p.whitespace-pre-wrap',
  response: '[data-message-role="assistant"] [data-hatch-assistant-message-body]',
  captureRows,
  streamingSelector,
  // 완료 표시가 마지막 글자보다 먼저 나타날 수 있다.
  settleDelay: 1200,
  hasCompleted(response) {
    return Boolean(
      response.querySelector('[data-hatch-markdown-streaming="false"]') &&
      !response.querySelector(streamingSelector),
    );
  },
};
