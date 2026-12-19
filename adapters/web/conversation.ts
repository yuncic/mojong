import { normalize, readEditor, visible, type Site, type RowFilter } from './dom';

function follows(first: HTMLElement, second: HTMLElement) {
  return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

function matchesPrompt(node: HTMLElement, prompt: string, site: Site) {
  const text = normalize(node.innerText);
  const expected = normalize(prompt);
  if (text === expected) return true;
  const compactText = (node.textContent ?? '').replace(/\s+/g, '');
  if (compactText === prompt.replace(/\s+/g, '')) return true;
  return Boolean(site.acceptsPartialQuestion && text.includes(expected));
}

export function trackConversation(site: Site) {
  const currentPage = () => location.origin + location.pathname;
  let boundPage = currentPage();
  let previous: HTMLElement | undefined;
  let previousKey: string | null = null;

  const lastResponse = () =>
    Array.from(document.querySelectorAll<HTMLElement>(site.response))
      .filter((node) => node.getClientRects().length)
      .at(-1);
  function refreshPrevious() {
    if (!previous || previous.isConnected || !previousKey || currentPage() !== boundPage) return;
    const replacement = Array.from(document.querySelectorAll<HTMLElement>(site.response)).find(
      (node) => site.responseKey?.(node) === previousKey,
    );
    if (replacement) previous = replacement;
  }
  function reason(editor?: HTMLElement) {
    refreshPrevious();
    if (
      currentPage() !== boundPage ||
      (!site.captureRows && (previous !== lastResponse() || (!previous && visible(site.question))))
    )
      return '새 채팅 필요';
    if (!editor) return visible('a[href*="/login"]') ? '로그인 필요' : '입력창 대기';
    if (site.streamingSelector && visible(site.streamingSelector)) return '응답 진행 중';
    if (normalize(readEditor(site, editor))) return '작성 중인 메시지 있음';
    return '';
  }

  function findQuestion(prompt: string, rows: RowFilter | undefined, clicked: boolean) {
    refreshPrevious();
    const questions = Array.from(document.querySelectorAll<HTMLElement>(site.question));
    if (site.extraQuestions)
      questions.push(...document.querySelectorAll<HTMLElement>(site.extraQuestions));
    return questions.reverse().find((question) => {
      if (rows && (!clicked || !rows.isNewQuestion(question))) return false;
      if (!question.getClientRects().length) return false;
      if (
        question.closest(
          'form, [contenteditable=true], [role=textbox], [data-chatgpt-composer], [data-chatgpt-assistant-response], [aria-label="DIL content"],[data-message-author-role="assistant"]',
        )
      )
        return false;
      if (!rows && previous && !follows(previous, question)) return false;
      return matchesPrompt(question, prompt, site);
    });
  }

  function findResponse(question: HTMLElement, rows?: RowFilter) {
    const response = lastResponse();
    if (!response || response === previous || previous?.contains(response)) return;
    if (rows && !rows.isNewResponse(response, question)) return;
    if (follows(question, response)) return response;
  }

  function remember(response: HTMLElement) {
    previous = response;
    previousKey = site.responseKey?.(response) ?? null;
    boundPage = currentPage();
  }

  function canSubmit() {
    if (currentPage() !== boundPage) return false;
    return Boolean(site.captureRows) || previous === lastResponse();
  }

  return { reason, findQuestion, findResponse, remember, canSubmit };
}
