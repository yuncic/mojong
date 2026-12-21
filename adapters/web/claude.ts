import type { Site } from './dom';
import { readMarkdownResponse } from './markdownResponse';

export const claude: Site = {
  model: 'claude',
  editor: '[data-testid="chat-input"][contenteditable=true]',
  question: '[data-testid="user-message"] .standard-markdown, [data-testid="user-message"] p',
  response: '[data-testid="assistant-message"] .standard-markdown',
  readResponse(response) {
    return readMarkdownResponse(response) ?? response.innerText;
  },
  settleDelay: 600,
  hasCompleted(response) {
    const article = response.closest('article');
    return Boolean(
      article?.querySelector(
        '[data-testid="action-bar-copy"]:not(:disabled,[aria-disabled=true])',
      ) &&
      !article.matches('[aria-busy=true]') &&
      !response.closest('[aria-busy=true]'),
    );
  },
};
