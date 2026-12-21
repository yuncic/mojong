// Background tabs can stop painting tokens while the site continues populating the DOM.
// Only serialize known answer elements. An unfinished widget must not end the turn.
export function readMarkdownResponse(
  response: HTMLElement,
  skipBlock?: (block: Element) => boolean,
): string | undefined {
  let complete = true;

  function children(element: Element): string {
    return Array.from(element.childNodes, read).join('');
  }

  function tableText(table: HTMLTableElement) {
    const rows = Array.from(table.rows);
    if (!rows.length) complete = false;
    return rows
      .map((row) => {
        if (!row.cells.length) complete = false;
        return Array.from(row.cells, (cell) => children(cell).trim()).join(' | ');
      })
      .join('\n');
  }

  function listText(list: Element) {
    const items = Array.from(list.children);
    if (!items.length) complete = false;
    let number = Number(list.getAttribute('start') ?? 1);
    return items
      .map((item) => {
        if (!item.matches('li')) complete = false;
        const marker = list.matches('ol') ? `${String(number++)}. ` : '- ';
        return marker + children(item).trim().replaceAll('\n', '\n  ');
      })
      .join('\n');
  }

  function read(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (!(node instanceof Element)) return '';
    if (
      node.matches(
        'button,[role=button],gem-icon-button,gem-popover,source-footnote,sources-carousel-inline,mat-icon,[hidden],[aria-hidden=true],script,style',
      )
    )
      return '';
    switch (node.localName) {
      case 'table-block':
      case 'code-block': {
        if (skipBlock?.(node)) return '';
        const selector = node.localName === 'table-block' ? 'table' : 'pre';
        const blocks = node.querySelectorAll(selector);
        if (blocks.length !== 1 || !blocks[0]) {
          complete = false;
          return '';
        }
        return read(blocks[0]);
      }
      case 'table':
        return `\n${tableText(node as HTMLTableElement)}\n`;
      case 'pre': {
        const code = children(node.querySelector('code') ?? node);
        if (!code.trim()) complete = false;
        return `\n${code}\n`;
      }
      case 'ol':
      case 'ul':
        return `\n${listText(node)}\n`;
      case 'br':
      case 'hr':
        return '\n';
      default:
        if (node.matches('p,h1,h2,h3,h4,h5,h6,blockquote')) return `${children(node)}\n`;
        if (node.matches('span,div,response-element,strong,em,b,i,u,s,a,code,sup,sub,mark'))
          return children(node);
        complete = false;
        return '';
    }
  }

  const text = children(response).trim();
  if (complete && text) return text;
}
