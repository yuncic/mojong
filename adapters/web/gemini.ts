import { type Site, hasCopyButton } from './dom';
export const gemini: Site = {
  model: 'gemini',
  editor: '.ql-editor[contenteditable="true"], [contenteditable="true"][aria-label*="Gemini"]',
  question: 'user-query .query-text, user-query',
  response: 'model-response message-content, model-response .markdown',
  acceptsPartialQuestion: true,
  hasCompleted: hasCopyButton,
};
