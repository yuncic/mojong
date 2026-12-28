function content(text: string, markdown = text) {
  return { text, markdown };
}

function codeFence(code: string, minimum: number) {
  let length = minimum;
  for (const match of code.matchAll(/`+/g)) length = Math.max(length, match[0].length + 1);
  return '`'.repeat(length);
}

function tableCell(markdown: string) {
  return markdown.trim().replace(/\n+/g, ' ').replaceAll('|', '\\|');
}

// 사이트가 이미 서식으로 변환한 문단과 셀에서는 일반 문자를 다시 문법으로 해석하지 않는다.
function escapeLiteral(text: string) {
  return text
    .replace(/[\\`*_[\]<>~#&]/g, '\\$&')
    .replace(
      /^(\s*)([-+=]|\d+[.)])(?=\s|$)/gm,
      (_, indent: string, marker: string) => `${indent + marker.slice(0, -1)}\\${marker.slice(-1)}`,
    );
}

function isExcluded(element: Element) {
  return (
    element.matches(
      'button,[role=button],gem-icon-button,gem-popover,source-footnote,sources-carousel-inline,mat-icon,[hidden],[aria-hidden=true],script,style,svg,img',
    ) ||
    (element instanceof HTMLElement && element.style.display === 'none')
  );
}

// Read both representations in one pass. Only the original text is sent to another AI.
export function readMarkdownResponse(
  response: HTMLElement,
  skipBlock?: (block: Element) => boolean,
) {
  let complete = true;

  function children(element: Element) {
    const result = content('');
    for (const child of element.childNodes) {
      const part = read(child);
      result.text += part.text;
      result.markdown += part.markdown;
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
      const literal = node.parentElement?.closest(
        'p,th,td,li,h1,h2,h3,h4,h5,h6,blockquote,a,strong,em,b,i',
      );
      return content(text, literal ? escapeLiteral(text) : text);
    }
    if (!(node instanceof Element) || isExcluded(node)) return content('');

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
        const code = children(node.querySelector('code') ?? node).text;
        if (!code.trim()) complete = false;
        const fence = codeFence(code, 3);
        return content(`\n${code}\n`, `\n\n${fence}\n${code.replace(/\n$/, '')}\n${fence}\n\n`);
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
  if (complete && text.trim()) return content(text.trim(), markdown.trim());
}
