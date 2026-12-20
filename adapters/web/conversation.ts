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
  let interruption: { node: HTMLElement; text: string; index: number } | undefined;
  function questionNodes() {
    const selector = [site.question, site.extraQuestions].filter(Boolean).join(',');
    return Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
      (node) =>
        node.getClientRects().length &&
        !node.closest(
          'form, [contenteditable=true], [role=textbox], [data-chatgpt-composer], [data-chatgpt-assistant-response], [aria-label="DIL content"],[data-message-author-role="assistant"]',
        ),
    );
  }

  // A stopped turn can have only a user row. ChatGPT remounts that row on the next send.
  function interruptedQuestion() {
    if (!interruption) return;
    if (!interruption.node.isConnected) {
      const replacement = questionNodes()[interruption.index];
      if (replacement && matchesPrompt(replacement, interruption.text, site)) {
        interruption.node = replacement;
      }
    }
    return interruption.node;
  }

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
      (!site.captureRows &&
        (previous !== lastResponse() ||
          (!previous && !interruption && visible(site.question)) ||
          (interruption && !interruptedQuestion()?.isConnected)))
    )
      return '새 채팅 필요';
    if (!editor) return visible('a[href*="/login"]') ? '로그인 필요' : '입력창 대기';
    if (site.streamingSelector && visible(site.streamingSelector)) return '응답 진행 중';
    if (normalize(readEditor(site, editor))) return '작성 중인 메시지 있음';
    return '';
  }

  function findQuestion(prompt: string, rows: RowFilter | undefined, clicked: boolean) {
    refreshPrevious();
    const boundary = interruptedQuestion() ?? previous;
    return questionNodes()
      .reverse()
      .find((question) => {
        if (rows && (!clicked || !rows.isNewQuestion(question))) return false;
        if (
          !rows &&
          boundary &&
          (!boundary.isConnected || !follows(boundary, question) || boundary.contains(question))
        )
          return false;
        return matchesPrompt(question, prompt, site);
      });
  }

  function hasLaterQuestion(question: HTMLElement) {
    return Array.from(document.querySelectorAll<HTMLElement>(site.question)).some(
      (node) => node.getClientRects().length && !question.contains(node) && follows(question, node),
    );
  }

  function findResponse(question: HTMLElement, rows?: RowFilter) {
    const response = lastResponse();
    if (!response || response === previous || previous?.contains(response)) return;
    if (rows && !rows.isNewResponse(response, question)) return;
    if (follows(question, response)) return response;
  }

  function rememberInterruption(question: HTMLElement, response?: HTMLElement) {
    if (response) remember(response);
    interruption = {
      node: question,
      text: question.innerText,
      index: questionNodes().indexOf(question),
    };
    boundPage = currentPage();
  }

  function remember(response: HTMLElement) {
    interruption = undefined;
    previous = response;
    previousKey = site.responseKey?.(response) ?? null;
    boundPage = currentPage();
  }

  function canSubmit() {
    if (currentPage() !== boundPage) return false;
    return Boolean(site.captureRows) || previous === lastResponse();
  }

  return {
    reason,
    hasLaterQuestion,
    findQuestion,
    findResponse,
    remember,
    rememberInterruption,
    canSubmit,
  };
}
