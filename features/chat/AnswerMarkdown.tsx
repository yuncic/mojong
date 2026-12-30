import type { Root } from 'mdast';
import Markdown, { type Components, type Options } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { visit } from 'unist-util-visit';
import { CodeBlock } from './CodeBlock';
import styles from './AnswerMarkdown.module.css';

// GFM은 머리글보다 오른쪽에 있는 셀을 버린다. 열 수가 맞지 않으면 표 원문을 보여준다.
function preserveExtraCells() {
  return (tree: Root, file: { toString(): string }) => {
    visit(tree, 'table', (table, index, parent) => {
      if (!parent || index === undefined || !table.position) return;
      const width = table.children[0]?.children.length;
      if (!width || table.children.every((row) => row.children.length <= width)) return;
      const { start, end } = table.position;
      parent.children[index] = {
        type: 'code',
        value: file.toString().slice(start.offset, end.offset),
      };
    });
  };
}

const plugins: Options['remarkPlugins'] = [[remarkGfm, { singleTilde: false }], preserveExtraCells];

const components: Components = {
  pre({ node, children }) {
    const block = node?.children[0];
    if (block?.type !== 'element' || block.tagName !== 'code') return <pre>{children}</pre>;
    const text = block.children[0];
    if (text && (text.type !== 'text' || block.children.length > 1)) return <pre>{children}</pre>;
    const classes = block.properties.className;
    const language = Array.isArray(classes)
      ? classes.find((value) => String(value).startsWith('language-'))
      : undefined;
    // Markdown 렌더러가 코드 끝에 붙인 줄바꿈 하나만 제외한다.
    return (
      <CodeBlock
        language={String(language ?? '').slice('language-'.length)}
        code={text?.value.replace(/\n$/, '') ?? ''}
      />
    );
  },
  a({ href, children }) {
    if (!href || !/^https?:\/\//i.test(href) || !URL.canParse(href)) return <>{children}</>;
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
  // 답변을 읽는 것만으로 외부 서버에 요청을 보내지 않는다.
  img({ alt }) {
    return alt || null;
  },
  table({ children }) {
    return (
      <div className={styles.tableScroll} role="region" aria-label="답변 표" tabIndex={0}>
        <table>{children}</table>
      </div>
    );
  },
};

export function AnswerMarkdown({ source }: { source: string }) {
  return (
    <div className={styles.answer}>
      <Markdown remarkPlugins={plugins} components={components}>
        {source}
      </Markdown>
    </div>
  );
}
