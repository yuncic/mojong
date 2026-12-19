import { type Site, hasCopyButton } from './dom';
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
    '[data-chatgpt-assistant-response] > h4 + div, [aria-label="DIL content"], [aria-label="ChatGPT의 말:"] p, [aria-label="ChatGPT said:"] p, [data-message-author-role="assistant"] .markdown, [data-turn="assistant"] .markdown, [data-message-author-role="assistant"]',
  extraQuestions: '[aria-label="대화"] p,[aria-label="Conversation"] p',
  readEditor,
  responseKey(node) {
    return (
      node
        .closest('[data-chatgpt-assistant-response]')
        ?.getAttribute('data-content-search-unit-key') ?? null
    );
  },
  hasCompleted: hasCopyButton,
};
