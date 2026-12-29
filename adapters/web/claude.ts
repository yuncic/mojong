import type { Site } from './dom';
import { readMarkdownResponse } from './markdownResponse';

export const claude: Site = {
  model: 'claude',
  editor: '[data-testid="chat-input"][contenteditable=true]',
  // 인용된 표와 코드가 여러 문단으로 분리되면 메시지 전체를 대조한다.
  question:
    '[data-testid="user-message"], [data-testid="user-message"] .standard-markdown, [data-testid="user-message"] p',
  response: '[data-testid="assistant-message"] .standard-markdown',
  readResponse: readMarkdownResponse,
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
  hiddenCompletionDelay(response, hasStop) {
    if (hasStop || response.closest('[aria-busy=true]')) return;
    const message = response.closest('[data-testid="assistant-message"]');
    // 답변 본문이나 다른 턴의 버튼을 완료 근거로 사용하지 않는다.
    const actions = message?.querySelector('[data-testid="message-actions"]');
    if (!actions || actions.closest('[aria-busy=true]')) return;
    const completedAction = actions.querySelector(
      'button:is([data-testid="action-bar-copy"], [data-testid="action-bar-retry"], [aria-label="Retry"], [aria-label="Good response"], [aria-label="Bad response"], [aria-label="다시 시도"], [aria-label="좋은 응답"], [aria-label="나쁜 응답"]):not(:disabled,[aria-disabled=true])',
    );
    if (completedAction) return 3500;
  },
};
