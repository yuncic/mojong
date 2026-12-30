import { codeLanguage, readCodeLanguage } from './codeLanguage';

// ChatGPT는 코드 위에 언어명과 버튼을 표시하고 편집 가능한 블록은 줄마다 div를 사용한다.
export function chatgptCodeBlocks(answer: HTMLElement) {
  const blocks = new Map<Element, { code: string; language: string }>();
  for (const viewport of answer.querySelectorAll('.chatgpt-code-scrollport')) {
    const source = viewport.querySelector('pre code, pre, .cm-content');
    if (!source || viewport.querySelector('.cm-gap')) continue;
    const lines = Array.from(source.querySelectorAll(':scope > .cm-line'));
    if (
      source.matches('.cm-content') &&
      (!lines.length || lines.length !== source.childElementCount)
    )
      continue;
    const code = lines.length
      ? lines.map((line) => line.textContent).join('\n')
      : source.textContent;
    if (!code?.trim()) continue;
    for (let body: Element | null = viewport; body && body !== answer; body = body.parentElement) {
      const header = body.previousElementSibling;
      if (!header || header.matches('.cm-announced')) continue;
      const wrapper = body.parentElement;
      if (
        !wrapper ||
        wrapper === answer ||
        wrapper.childElementCount !== 2 ||
        !header.matches('div')
      )
        break;
      const label = header.querySelector(':scope > div:first-of-type');
      if (!label || label.children.length || header.querySelector('pre,.chatgpt-code-scrollport'))
        break;
      const language = codeLanguage(label.textContent);
      if (language && body.querySelectorAll('.chatgpt-code-scrollport').length <= 1) {
        blocks.set(wrapper, {
          code,
          language: readCodeLanguage(viewport.querySelector('pre code') ?? source) || language,
        });
      }
      break;
    }
  }
  return blocks;
}
