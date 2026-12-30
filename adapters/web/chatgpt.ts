import { chatgptCodeBlocks } from './chatgptCode';
import type { Site } from './dom';
import { readMarkdownResponse } from './markdownResponse';

function readResponse(response: HTMLElement) {
  // The accessible label can match a paragraph after the table in the same answer.
  const answer = response.matches('p, table')
    ? (response.closest<HTMLElement>(
        '.markdown, [aria-label="DIL content"], [data-chatgpt-assistant-response] > h4 + div, [aria-label="ChatGPT의 말:"], [aria-label="ChatGPT said:"]',
      ) ?? response)
    : response;
  const text = answer.innerText.trim();
  if (!text) return;
  // 알 수 없는 위젯이 있으면 innerText를 Markdown으로 다시 해석하지 않는다.
  return {
    text,
    markdown: readMarkdownResponse(answer, undefined, chatgptCodeBlocks(answer))?.markdown ?? '',
  };
}

function hasAnswerCopy(response: HTMLElement, requireLayout: boolean) {
  if (response.closest('[aria-busy=true]') || response.querySelector('[aria-busy=true]'))
    return false;
  const buttons = document.querySelectorAll(
    'button[aria-label="복사"], [role="button"][aria-label="복사"], button[aria-label="응답 복사"], button[aria-label="Copy"], button[aria-label="Copy response"], button[data-testid="copy-turn-action-button"]',
  );
  for (const button of buttons) {
    if (button.matches(':disabled,[aria-disabled=true]') || button.closest('pre,code,form'))
      continue;
    if (response.contains(button)) continue;
    if (!(response.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
    if (button.getClientRects().length) return true;
    if (!requireLayout && button.matches('[data-testid="copy-turn-action-button"]')) return true;
  }
  return false;
}

function readEditor(editor: HTMLElement) {
  // ChatGPT renders follow-up suggestions inside an otherwise empty paragraph.
  const suggestion =
    'p.placeholder > .ProseMirror-widget[contenteditable="false"][aria-hidden="true"]';
  if (!editor.matches('.ProseMirror') || !editor.querySelector(suggestion)) return editor.innerText;
  const copy = editor.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(suggestion).forEach((widget) => widget.remove());
  return copy.textContent ?? '';
}
export const chatgpt: Site = {
  model: 'chatgpt',
  editor:
    'textarea#mobile-composer-prompt, #prompt-textarea, textarea[placeholder*="ChatGPT"], [contenteditable="true"][role="textbox"]',
  question:
    '.bg-user-message .whitespace-pre-wrap, [aria-label="나의 말:"] p, [aria-label="You said:"] p, [data-message-author-role="user"], [data-turn="user"]',
  response:
    '[data-chatgpt-assistant-response] > h4 + div, [aria-label="DIL content"], :is([aria-label="ChatGPT의 말:"], [aria-label="ChatGPT said:"]) :is(p, table), [data-message-author-role="assistant"] .markdown, [data-turn="assistant"] .markdown, [data-message-author-role="assistant"]',
  extraQuestions: '[aria-label="대화"] p,[aria-label="Conversation"] p',
  readEditor,
  readResponse,
  responseKey(node) {
    return (
      node
        .closest('[data-chatgpt-assistant-response]')
        ?.getAttribute('data-content-search-unit-key') ?? null
    );
  },
  settleDelay: 600,
  hasCompleted: (response) => hasAnswerCopy(response, true),
  hiddenCompletionDelay(response, hasStop) {
    if (!hasStop && hasAnswerCopy(response, false)) return 3500;
  },
};
