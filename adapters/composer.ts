const sendLabel =
  /^(메시지 보내기|프롬프트 보내기|보내기|전송|메시지 전송|프롬프트 전송|질문 보내기|프롬프트 제출|제출|Send|Send message|Send prompt|Submit|Submit prompt)$/i;

export function sendButton(editor: HTMLElement) {
  const form = editor.closest('form');
  const scope = form ?? document;
  const buttons = Array.from(scope.querySelectorAll('button,[role="button"]')).filter(
    (button): button is HTMLElement =>
      button instanceof HTMLElement &&
      button.getClientRects().length > 0 &&
      !button.matches(':disabled,[aria-disabled=true],[hidden]'),
  );
  const named = buttons.find((button) => {
    const label = (button.getAttribute('aria-label') ?? button.title).trim();
    return (
      button.matches('[data-testid="send-button"]') ||
      sendLabel.test(label) ||
      (button.id === 'composer-submit-button' && !label && button.matches('[type=submit]'))
    );
  });
  if (named || !form || !editor.matches('#prompt-textarea,#mobile-composer-prompt')) return named;
  const submits = buttons.filter(
    (button) =>
      button.matches('button[type=submit]') &&
      !button.getAttribute('aria-label') &&
      !button.title &&
      !button.innerText.trim(),
  );
  return submits.length === 1 ? submits[0] : undefined;
}

export function fill(editor: HTMLElement, text: string) {
  if (editor instanceof HTMLTextAreaElement) {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(
      editor,
      text,
    );
  } else if (editor.matches('.ProseMirror,#prompt-textarea')) {
    // Keep the rich editor's paragraph structure so it can update its document.
    const blocks = text.split('\n').map((line) => {
      const p = document.createElement('p');
      p.textContent = line;
      return p;
    });
    editor.replaceChildren(...blocks);
  } else {
    editor.replaceChildren(document.createTextNode(text));
  }
  editor.dispatchEvent(
    new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }),
  );
}
