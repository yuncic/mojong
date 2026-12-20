import type { Site } from './dom';
export const claude: Site = {
  model: 'claude',
  editor: '[data-testid="chat-input"][contenteditable=true]',
  question: '[data-testid="user-message"] .standard-markdown, [data-testid="user-message"] p',
  response: '[data-testid="assistant-message"] .standard-markdown',
  hasCompleted(response) {
    return Boolean(response.closest('article')?.querySelector('[data-testid="action-bar-copy"]'));
  },
};
