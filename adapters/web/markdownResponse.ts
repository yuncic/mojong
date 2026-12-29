import { readCodeLanguage } from './codeLanguage';

function content(text: string, markdown = text) {
  return { text, markdown };
}

function codeFence(code: string, minimum: number) {
  let length = minimum;
  for (const match of code.matchAll(/`+/g)) length = Math.max(length, match[0].length + 1);
  return '`'.repeat(length);
}

function codeBlock(code: string, language: string) {
  const fence = codeFence(code, 3);
  return content(
    `\n${code}\n`,
    `\n\n${fence}${language}\n${code.replace(/\n$/, '')}\n${fence}\n\n`,
  );
}

function tableCell(markdown: string) {
  return markdown.trim().replace(/\n+/g, ' ').replaceAll('|', '\\|');
}

// HTML로 렌더링된 내용은 태그만 서식으로 바꾸고 글자는 그대로 표시한다.
function escapeLiteral(text: string) {
  return text
    .replace(/[\\`*_[\]<>~#&]/g, '\\$&')
    .replace(/^([ \t]*)([-+=])/gm, '$1\\$2')
    .replace(/^([ \t]*\d+)([.)])(?=\s|$)/gm, '$1\\$2');
}

// 강조 안쪽의 기호와 바깥쪽의 글자가 맞닿으면 CommonMark가 별표를 일반 문자로 읽는다.
// 바깥 글자 하나만 문자 참조로 쓰면 표시되는 문장과 전달 원문은 바뀌지 않는다.
function characterReference(letter: string) {
  return `&#${letter.codePointAt(0)};`;
}

// 태그가 전혀 없는 답변에서도 표 구분선, 제목, 목록, 인용, 코드 블록은 원문으로 파싱한다.
// 별표나 링크 정의 한 줄만으로는 일반 문구와 Markdown 원문을 구분할 수 없다.
function hasMarkdownBlock(text: string) {
  const tableDivider = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*\|/m;
  const blockStart = /^ {0,3}(?:#{1,6}[ \t]|>[ \t]|`{3,}|~{3,}|(?:[-+*]|\d+[.)])[ \t])/m;
  return tableDivider.test(text) || blockStart.test(text);
}

function isExcluded(element: Element) {
  return (
    element.matches(
      'button,[role=button],gem-icon-button,gem-popover,source-footnote,sources-carousel-inline,mat-icon,[hidden],[aria-hidden=true],script,style,svg,img',
    ) ||
    (element instanceof HTMLElement && element.style.display === 'none')
  );
}

// DOM을 한 번 순회해 본문과 한도 초과 시 사용할 일반 텍스트를 추출한다.
export function readMarkdownResponse(
  response: HTMLElement,
  skipBlock?: (block: Element) => boolean,
  codeBlocks?: ReadonlyMap<Element, { code: string; language: string }>,
) {
  let complete = true;
  let hasRenderedContent = false;

  function children(element: Element) {
    const result = content('');
    let afterEmphasisEndingInSymbol = false;
    for (const child of element.childNodes) {
      const part = read(child);
      result.text += part.text;
      if (!part.markdown) continue;
      if (element === response && child instanceof Element) hasRenderedContent = true;
      if (part.markdown.startsWith('*') && /^[\p{P}\p{S}]/u.test(part.text)) {
        result.markdown = result.markdown.replace(/[\p{L}\p{N}]$/u, characterReference);
      }
      result.markdown += afterEmphasisEndingInSymbol
        ? part.markdown.replace(/^[\p{L}\p{N}]/u, characterReference)
        : part.markdown;
      afterEmphasisEndingInSymbol = part.markdown.endsWith('*') && /[\p{P}\p{S}]$/u.test(part.text);
    }
    return result;
  }

  function tableText(table: HTMLTableElement) {
    const rows = Array.from(table.rows)
      .filter((row) => !isExcluded(row) && !isExcluded(row.parentElement ?? table))
      .map((row) =>
        Array.from(row.cells, (cell) => (isExcluded(cell) ? content('') : children(cell))),
      );
    const header = rows[0];
    if (!header?.length || rows.some((row) => !row.length)) {
      complete = false;
      return content('');
    }
    const text = rows.map((row) => row.map((cell) => cell.text.trim()).join(' | ')).join('\n');
    // GFM drops cells beyond the header width. Keep every value visible while rows are growing.
    if (rows.some((row) => row.length !== header.length)) {
      return content(`\n${text}\n`, `\n\n${escapeLiteral(text).replaceAll('|', '\\|')}\n\n`);
    }
    const lines = rows.map(
      (row) => `| ${row.map((cell) => tableCell(cell.markdown)).join(' | ')} |`,
    );
    lines.splice(1, 0, `| ${header.map(() => '---').join(' | ')} |`);
    return content(`\n${text}\n`, `\n\n${lines.join('\n')}\n\n`);
  }

  function listText(list: Element) {
    const items = Array.from(list.children).filter((item) => !isExcluded(item));
    if (!items.length) complete = false;
    let number = Number(list.getAttribute('start') ?? 1);
    const lines = items.map((item) => {
      if (!item.matches('li')) complete = false;
      const marker = list.matches('ol') ? `${String(number++)}. ` : '- ';
      const { text, markdown } = children(item);
      return content(
        marker + text.trim().replaceAll('\n', '\n  '),
        marker + markdown.trim().replaceAll('\n', `\n${' '.repeat(marker.length)}`),
      );
    });
    return content(
      `\n${lines.map((line) => line.text).join('\n')}\n`,
      `\n${lines.map((line) => line.markdown).join('\n')}\n\n`,
    );
  }

  function read(node: Node): ReturnType<typeof content> {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? '';
      return content(text, escapeLiteral(text));
    }
    if (!(node instanceof Element) || isExcluded(node)) return content('');

    const block = codeBlocks?.get(node);
    if (block) return codeBlock(block.code, block.language);
    switch (node.localName) {
      case 'table-block':
      case 'code-block': {
        if (skipBlock?.(node)) return content('');
        const selector = node.localName === 'table-block' ? 'table' : 'pre';
        const blocks = node.querySelectorAll(selector);
        if (blocks.length !== 1 || !blocks[0]) {
          complete = false;
          return content('');
        }
        return read(blocks[0]);
      }
      case 'table':
        return tableText(node as HTMLTableElement);
      case 'pre': {
        const source = node.querySelector('code') ?? node;
        const code = children(source).text;
        if (!code.trim()) complete = false;
        return codeBlock(code, readCodeLanguage(source));
      }
      case 'ol':
      case 'ul':
        return listText(node);
      case 'br':
        return content('\n');
      case 'hr':
        return content('\n', '\n\n---\n\n');
    }

    const { text, markdown } = children(node);
    if (node.matches('h1,h2,h3,h4,h5,h6')) {
      const prefix = '#'.repeat(Number(node.localName[1]));
      return content(`${text}\n`, `\n\n${prefix} ${markdown.trim()}\n\n`);
    }
    switch (node.localName) {
      case 'p':
        return content(`${text}\n`, `${markdown}\n\n`);
      case 'div':
        return content(text, `${markdown}\n`);
      case 'blockquote':
        return content(`${text}\n`, `\n\n> ${markdown.trim().replaceAll('\n', '\n> ')}\n\n`);
      case 'strong':
      case 'b':
        return content(text, `**${markdown}**`);
      case 'em':
      case 'i':
        return content(text, `*${markdown}*`);
      case 's':
      case 'del':
        return content(text, `~~${markdown}~~`);
      case 'code': {
        const language = readCodeLanguage(node);
        if ((language || text.includes('\n')) && !node.closest('td,th,pre'))
          return codeBlock(text, language);
        const fence = codeFence(text, 1);
        return content(text, `${fence} ${text} ${fence}`);
      }
      case 'a': {
        const url = node.getAttribute('href');
        if (!url || !/^https?:\/\//i.test(url) || !URL.canParse(url))
          return content(text, markdown);
        const href = new URL(url).href.replaceAll('|', '%7C');
        return content(text, `[${markdown}](<${href}>)`);
      }
      default:
        if (node.matches('span,response-element,u,sup,sub,mark')) return content(text, markdown);
        complete = false;
        return content('');
    }
  }

  const { text, markdown } = children(response);
  if (!complete || !text.trim()) return;
  const rawMarkdown = !hasRenderedContent && hasMarkdownBlock(text);
  return content(text.trim(), rawMarkdown ? text.trim() : markdown.trim());
}
