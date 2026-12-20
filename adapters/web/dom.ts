export type Site = {
  model: 'chatgpt' | 'gemini' | 'claude' | 'muse';
  editor: string;
  question: string;
  response: string;
  extraQuestions?: string;
  readEditor?: (editor: HTMLElement) => string;
  responseKey?: (response: HTMLElement) => string | null;
  hasCompleted: (response: HTMLElement) => boolean;
  acceptsPartialQuestion?: boolean;
  streamingSelector?: string;
  settleDelay?: number;
  captureRows?: () => RowFilter;
};

export type RowFilter = {
  isNewQuestion: (question: HTMLElement) => boolean;
  isNewResponse: (response: HTMLElement, question: HTMLElement) => boolean;
};

export function visible(selector: string) {
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
    (element) => element.getClientRects().length,
  );
}
export function normalize(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}

export function stopButton() {
  return visible(
    'button[aria-label*="중지"],button[aria-label*="중단"],button[aria-label*="Stop"],button[data-testid="stop-button"]',
  );
}

export function hasCopyButton(response: HTMLElement) {
  return Array.from(
    document.querySelectorAll(
      '[aria-label="응답 복사"],button[aria-label="복사"],[role="button"][aria-label="복사"],model-response [aria-label="복사"],[aria-label="Copy response"],button[aria-label*="Copy"],button[data-testid="copy-turn-action-button"]',
    ),
  ).some(
    (button) =>
      button.getClientRects().length > 0 &&
      Boolean(response.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING) &&
      !response.contains(button),
  );
}

export function readEditor(site: Site, editor: HTMLElement) {
  if (editor instanceof HTMLTextAreaElement) return editor.value;
  return site.readEditor ? site.readEditor(editor) : editor.innerText;
}
