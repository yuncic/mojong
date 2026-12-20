import { type Site } from './dom';
export const gemini: Site = {
  model: 'gemini',
  editor: '.ql-editor[contenteditable="true"], [contenteditable="true"][aria-label*="Gemini"]',
  question: 'user-query .query-text, user-query',
  response: 'model-response message-content, model-response .markdown',
  acceptsPartialQuestion: true,
  settleDelay: 600,
  hasCompleted(response) {
    // The action bar may have no layout box while Gemini is in the background.
    const turn = response.closest('model-response');
    return Boolean(
      turn?.querySelector(
        'message-actions copy-button button:not(:disabled,[aria-disabled=true])',
      ) && !turn.querySelector('[aria-busy=true]'),
    );
  },
};
