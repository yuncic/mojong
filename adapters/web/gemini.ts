import { visible, type Site } from './dom';
import { readMarkdownResponse } from './markdownResponse';

// Gemini can embed a hidden calculation and its output before the actual answer.
function isHiddenCalculation(block: Element) {
  if (!block.matches('code-block')) return false;
  const container = block.querySelector(':scope > .code-block');
  return Boolean(
    container?.querySelector('pre code.code-result-container') &&
    !container.getClientRects().length,
  );
}

export const gemini: Site = {
  model: 'gemini',
  editor: '.ql-editor[contenteditable="true"], [contenteditable="true"][aria-label*="Gemini"]',
  question: 'user-query .query-text, user-query',
  response: 'model-response message-content, model-response .markdown',
  acceptsPartialQuestion: true,
  readResponse: (response) => readMarkdownResponse(response, isHiddenCalculation),
  settleDelay: 600,
  hasCompleted(response) {
    // The action bar may have no layout box while Gemini is in the background.
    const turn = response.closest('model-response');
    return Boolean(
      turn?.querySelector(
        'message-actions copy-button button:not(:disabled,[aria-disabled=true])',
      ) && !turn.querySelector('[aria-busy=true]:not(.hotline-card-live-region)'),
    );
  },
  hiddenCompletionDelay(response, hasStop) {
    if (hasStop) return;
    const turn = response.closest('model-response');
    // The animation may keep markdown busy after the composer returns to voice input.
    if (!turn?.querySelector('.model-response-label-announcer[aria-busy=false]')) return;
    if (!response.matches('.markdown[aria-busy]')) return;
    if (turn.querySelectorAll('message-content .markdown').length !== 1) return;
    if (
      !visible('input-area-v2 speech-dictation-mic-button button:enabled mat-icon[fonticon="mic"]')
    )
      return;
    return 3500;
  },
};
