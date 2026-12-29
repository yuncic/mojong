import { newChatRequired } from '@/shared/protocol';
import { normalize, readEditor, visible, type Site } from './dom';

export const draftWarning = '작성 중인 메시지 있음';

function follows(first: HTMLElement, second: HTMLElement) {
  return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

// ChatGPT와 Claude는 전송 후 코드 블록을 그리면서 경계 기호를 숨긴다.
// 모종이 생성한 블록의 양 끝만 제거하고 코드 내부와 나머지 질문 전체를 대조한다.
export function matchesRenderedCode(node: HTMLElement, prompt: string) {
  if (!prompt.includes('```')) return false;
  const lines = prompt.replace(/(<answer\d*>)(?=`{3,}\n)/g, '$1\n').split('\n');
  let opening = -1;
  for (const [index, line] of lines.entries()) {
    if (opening < 0) {
      if (/^`{3,}$/.test(line)) opening = index;
      continue;
    }
    const fence = lines[opening]!;
    if (
      line !== fence &&
      !(line.startsWith(fence) && /^<\/answer\d*>$/.test(line.slice(fence.length)))
    )
      continue;
    lines[opening] = '';
    lines[index] = line.slice(fence.length);
    opening = -1;
  }
  const rendered = lines.join('\n');
  if (rendered === prompt) return false;
  const expected = rendered.replace(/\s+/g, '');
  return (
    expected.length > 0 &&
    [node.innerText, node.textContent].some((value) => value?.replace(/\s+/g, '') === expected)
  );
}

function matchesPrompt(node: HTMLElement, prompt: string, site: Site) {
  const text = normalize(node.innerText);
  const expected = normalize(prompt);
  if (text === expected) return true;
  const compactText = (node.textContent ?? '').replace(/\s+/g, '');
  if (compactText === prompt.replace(/\s+/g, '')) return true;
  if (matchesRenderedCode(node, prompt)) return true;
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
      previous !== lastResponse() ||
      (!previous && !interruption && visible(site.question)) ||
      (interruption && !interruptedQuestion()?.isConnected)
    )
      return newChatRequired;
    if (!editor) return visible('a[href*="/login"]') ? '로그인 필요' : '입력창 대기';

    if (normalize(readEditor(site, editor))) return draftWarning;
    return '';
  }

  function findQuestion(prompt: string) {
    refreshPrevious();
    const boundary = interruptedQuestion() ?? previous;
    return questionNodes()
      .reverse()
      .find((question) => {
        if (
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

  function findResponse(question: HTMLElement) {
    const response = lastResponse();
    if (!response || response === previous || previous?.contains(response)) return;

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
    return previous === lastResponse();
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
