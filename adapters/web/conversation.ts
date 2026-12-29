import { codeLanguage } from './codeLanguage';
import { newChatRequired } from '@/shared/protocol';
import { normalize, readEditor, visible, type Site } from './dom';

export const draftWarning = '작성 중인 메시지 있음';

function follows(first: HTMLElement, second: HTMLElement) {
  return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

// 사이트가 코드 경계를 숨기고 언어 이름만 별도 제목으로 표시할 수 있다.
// 닫힌 블록만 바꾸고 인용 태그, 코드 내부 백틱과 질문의 나머지는 그대로 비교한다.
function renderedParts(prompt: string) {
  const lines = prompt.split(/\r?\n/);
  const parts: { before: string; language: string }[] = [];
  let opening: { index: number; fence: string; language: string; prefix: string } | undefined;
  let start = 0;
  for (const [index, line] of lines.entries()) {
    if (!opening) {
      const match = /^(<answer\d*>)?(`{3,})([^`]*)$/.exec(line);
      if (!match) continue;
      const language = codeLanguage(match[3]);
      if (match[3]?.trim() && !language) continue;
      opening = { index, fence: match[2]!, language, prefix: match[1] ?? '' };
      continue;
    }
    if (!line.startsWith(opening.fence)) continue;
    const suffix = line.slice(opening.fence.length);
    if (suffix && !/^<\/answer\d*>$/.test(suffix)) continue;
    const before = lines.slice(start, opening.index).join('') + opening.prefix;
    parts.push({ before: before.replace(/\s+/g, ''), language: opening.language });
    start = opening.index + 1;
    lines[index] = suffix;
    opening = undefined;
  }
  return { parts, tail: lines.slice(start).join('').replace(/\s+/g, '') };
}

export function matchesRenderedCode(node: HTMLElement, prompt: string) {
  if (!prompt.includes('```')) return false;
  const { parts, tail } = renderedParts(prompt);
  if (!parts.length) return false;
  return [node.innerText, node.textContent].some((value) => {
    const actual = value?.replace(/\s+/g, '');
    if (!actual) return false;
    let offset = 0;
    for (const [index, { before, language }] of parts.entries()) {
      if (!actual.startsWith(before, offset)) return false;
      offset += before.length;
      if (!language) continue;
      // C 코드가 char로 시작하는 경우처럼 본문 첫 글자를 언어명으로 소비하지 않는다.
      const next = parts[index + 1]?.before;
      if (next === undefined ? actual.slice(offset) === tail : actual.startsWith(next, offset))
        continue;
      const label = actual.slice(offset, offset + language.length);
      if (label.toLowerCase() !== language.toLowerCase()) return false;
      offset += language.length;
    }
    return actual.slice(offset) === tail;
  });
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
