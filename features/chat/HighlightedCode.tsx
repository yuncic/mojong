import type { ReactNode } from 'react';
import { createLowlight } from 'lowlight';
import python from 'highlight.js/lib/languages/python';
import typescript from 'highlight.js/lib/languages/typescript';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import bash from 'highlight.js/lib/languages/bash';
import java from 'highlight.js/lib/languages/java';
import sql from 'highlight.js/lib/languages/sql';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';

const highlighter = createLowlight({
  python,
  typescript,
  javascript,
  json,
  bash,
  java,
  sql,
  css,
  xml,
});
const names = new Map([
  ['python', 'Python'],
  ['py', 'Python'],
  ['typescript', 'TypeScript'],
  ['ts', 'TypeScript'],
  ['javascript', 'JavaScript'],
  ['js', 'JavaScript'],
  ['jsx', 'JSX'],
  ['tsx', 'TSX'],
  ['json', 'JSON'],
  ['bash', 'Bash'],
  ['sh', 'Shell'],
  ['java', 'Java'],
  ['sql', 'SQL'],
  ['css', 'CSS'],
  ['html', 'HTML'],
  ['xml', 'XML'],
]);

export function languageName(language: string) {
  return names.get(language.toLowerCase()) ?? (language || '코드');
}

// 라이브러리에서 나온 텍스트와 토큰 색상만 React에 넘긴다.
type Tokens = ReturnType<typeof highlighter.highlight>['children'];
function renderTokens(tokens: Tokens): ReactNode {
  return tokens.map((token, index) => {
    if (token.type === 'text') return token.value;
    if (token.type !== 'element') return null;
    const classes = token.properties.className;
    return (
      <span key={index} className={Array.isArray(classes) ? classes.join(' ') : undefined}>
        {renderTokens(token.children)}
      </span>
    );
  });
}

export function HighlightedCode({ code, language }: { code: string; language: string }) {
  const grammar = language.toLowerCase();
  if (!grammar || !highlighter.registered(grammar)) return code;
  try {
    return renderTokens(highlighter.highlight(grammar, code).children);
  } catch {
    return code;
  }
}
