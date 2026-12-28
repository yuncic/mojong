export type Site = {
  model: 'chatgpt' | 'gemini' | 'claude';
  editor: string;
  question: string;
  response: string;
  extraQuestions?: string;
  readEditor?: (editor: HTMLElement) => string;
  responseKey?: (response: HTMLElement) => string | null;
  hasCompleted: (response: HTMLElement) => boolean;
  hiddenCompletionDelay?: (response: HTMLElement, hasStop: boolean) => number | undefined;
  // A parser returning undefined needs more DOM updates before we can publish the response.
  readResponse: (response: HTMLElement) => { text: string; markdown: string } | undefined;
  acceptsPartialQuestion?: boolean;

  settleDelay?: number;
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

export function readEditor(site: Site, editor: HTMLElement) {
  if (editor instanceof HTMLTextAreaElement) return editor.value;
  return site.readEditor ? site.readEditor(editor) : editor.innerText;
}
