// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { matchesRenderedCode } from '@/adapters/web/conversation';
import { chatgpt } from '@/adapters/web/chatgpt';
import { claude } from '@/adapters/web/claude';
import { gemini } from '@/adapters/web/gemini';

function answer(html: string) {
  const element = document.createElement('div');
  element.innerHTML = html;
  return element;
}

const table =
  '<table><tr><th>업체</th><th>옵션</th></tr>' +
  '<tr><td><strong>A</strong></td><td>납품 | Delivery<br>무료</td></tr></table>';

test('Gemini 표는 셀 안의 세로줄과 줄바꿈을 행과 열로 해석하지 않고 전달 원문을 유지한다', () => {
  const response = answer(
    `<response-element><table-block><button>복사</button>${table}</table-block></response-element>`,
  );
  expect(gemini.readResponse(response)).toEqual({
    text: '업체 | 옵션\nA | 납품 | Delivery\n무료',
    markdown: '| 업체 | 옵션 |\n| --- | --- |\n| **A** | 납품 \\| Delivery 무료 |',
  });
});

test('ChatGPT에서 문단 없이 표만 있는 응답도 선택한다', () => {
  const page = answer(`<div aria-label="ChatGPT said:">${table}</div>`);
  const selected = page.querySelector<HTMLElement>(chatgpt.response)!;
  Object.defineProperty(page.firstElementChild, 'innerText', {
    value: '업체\t옵션\nA\t납품 | Delivery 무료',
  });
  expect(chatgpt.readResponse(selected)?.markdown).toContain('| --- | --- |');
});

test('ChatGPT 본문 끝의 문단이 선택되어도 앞의 표와 원문을 함께 읽는다', () => {
  const response = answer(`${table}<p>끝</p>`);
  response.className = 'markdown';
  const text = '업체\t옵션\nA\t납품 | Delivery\n무료\n끝';
  Object.defineProperty(response, 'innerText', { value: text });
  const result = chatgpt.readResponse(response.querySelector('p')!);
  expect(result?.text).toBe(text);
  expect(result?.markdown).toContain('| --- | --- |');
  expect(result?.markdown).toMatch(/끝$/);
});

test('ChatGPT의 알 수 없는 위젯이 포함되면 일반 텍스트로 표시한다', () => {
  const response = answer('<custom-widget>[참고]: https://example.org</custom-widget>');
  const text = '[참고]: https://example.org';
  Object.defineProperty(response, 'innerText', { value: text });
  expect(chatgpt.readResponse(response)).toEqual({ text, markdown: '' });
});

test('제목, 인용문, 목록과 링크의 서식은 전달 원문에 섞이지 않는다', () => {
  const response = answer(
    '<h2>견적</h2><blockquote>첫 줄<br>둘째 줄</blockquote>' +
      '<ol start="2"><li><em>기본</em><ul><li>배송</li></ul></li></ol>' +
      '<p><a href="https://example.com/p(1)">조건</a><a href="javascript:alert(1)">주의</a></p>',
  );
  const result = claude.readResponse(response);
  expect(result?.text).toBe('견적\n첫 줄\n둘째 줄\n\n2. 기본\n  - 배송\n조건주의');
  expect(result?.markdown).toMatch(/^## 견적/);
  expect(result?.markdown).toContain('> 첫 줄\n> 둘째 줄');
  expect(result?.markdown).toContain('2. *기본*\n   - 배송');
  expect(result?.markdown).toContain('[조건](<https://example.com/p(1)>)주의');
  expect(result?.markdown).not.toContain('javascript:');
});

test('코드 안의 백틱과 Markdown 문법을 그대로 보존한다', () => {
  const response = answer(
    '<p>표현 <code>a`b</code></p><pre><button>복사</button><code>```\n<span>**예시**</span>\n```</code></pre>',
  );
  const result = claude.readResponse(response);
  expect(result?.text).toBe('표현 a`b\n\n```\n**예시**\n```');
  expect(result?.markdown).toContain('`` a`b ``');
  expect(result?.markdown).toContain('````\n```\n**예시**\n```\n````');
});

test('위젯이 비면 완료를 기다리고 열이 늘어나는 동안에도 값을 숨기지 않는다', () => {
  const response = answer('<p>비교</p><table-block></table-block>');
  expect(gemini.readResponse(response)).toBeUndefined();
  const block = response.querySelector('table-block')!;
  block.innerHTML = '<table><tr><th>업체</th></tr><tr><td>A</td><td>30원</td></tr></table>';
  expect(gemini.readResponse(response)?.markdown).toContain('30원');
  block.querySelector('tr')!.insertAdjacentHTML('beforeend', '<th>금액</th>');
  expect(gemini.readResponse(response)?.markdown).toContain('| A | 30원 |');
});

test('숨긴 계산과 도구를 빼고 본문에 남은 GFM 원문을 유지한다', () => {
  const gfm = '| 업체 | 금액 |\n| --- | --- |\n| A | 30원 |';
  const response = answer(
    `<code-block><div class="code-block"><pre><code class="code-result-container">계산</code></pre></div></code-block>` +
      `<button>도구</button><span aria-hidden="true">장식</span><span hidden>숨김</span>${gfm}`,
  );
  expect(gemini.readResponse(response)).toEqual({ text: gfm, markdown: gfm });
});

test('pre 밖에서 여러 줄로 표시된 코드도 줄바꿈과 코드 경계를 유지한다', () => {
  const code = 'cost = 210000\nprint(cost * 2)';
  const node = answer(`<div>Python</div><code>${code}</code>`);
  Object.defineProperty(node, 'innerText', { value: code });
  expect(chatgpt.readResponse(node)?.markdown).toContain(['```', code, '```'].join('\n'));
});

test('Claude가 여러 문단에 나눈 질문 전체를 대조할 수 있다', () => {
  const page = answer(
    '<article><div data-testid="user-message"><p>견적</p><p>코드</p></div></article>',
  );
  expect(page.querySelector(claude.question)?.textContent).toBe('견적코드');
});

test('Claude가 코드 경계만 숨겼을 때 전체 내용이 같은 질문만 인정한다', () => {
  const node = answer(
    '<div data-testid="user-message"><p>표</p><pre>cost = 21</pre><p>결과는?</p></div>',
  ).firstElementChild as HTMLElement;
  const prompt = '표\n```\ncost = 21\n```\n결과는?';
  expect(matchesRenderedCode(node, prompt)).toBe(true);
  expect(matchesRenderedCode(node, prompt.replace('21', '34'))).toBe(false);
  expect(matchesRenderedCode(node, prompt.replace('결과는?', ''))).toBe(false);
});

test('여러 인용의 코드 경계만 숨겨도 코드 내부 백틱과 종료 태그를 보존한다', () => {
  const code = 'const cost = `21`';
  const prompt = ['<answer>표', '```', code, '```</answer>'].join('\n');
  const node = answer(
    '<p>&lt;answer&gt;표</p><pre>const cost = `21`</pre>&lt;/answer&gt;'.repeat(3),
  );
  expect(matchesRenderedCode(node, Array(3).fill(prompt).join('\n'))).toBe(true);
  expect(matchesRenderedCode(node, Array(3).fill(prompt.replace('`21`', '21')).join('\n'))).toBe(
    false,
  );
});

test.each([
  ['<pre><code class="highlight language-python">print(42)</code></pre>', 'python'],
  ['<pre data-language="TypeScript"><code>print(42)</code></pre>', 'TypeScript'],
  [
    '<code-block><div class="code-block-decoration"><span>C++</span></div><pre>print(42)</pre></code-block>',
    'C++',
  ],
  ['<code data-lang="c#">print(42)</code>', 'c#'],
  ['<pre data-language="bad&#10;label">print(42)</pre>', ''],
])('명시된 코드 언어만 여는 경계에 보존한다 %s', (html, language) => {
  const result = claude.readResponse(answer(html));
  expect(result?.markdown).toBe(['```'.concat(language), 'print(42)', '```'].join('\n'));
});

test.each(['', 'Python', 'python'])(
  '언어 표시가 "%s"인 경우에도 코드와 인용 태그를 대조한다',
  (label) => {
    const prompt = '<answer2>```python\nprint(42)\n```</answer2>\n결과는?';
    const node = answer(`&lt;answer2&gt;${label}<pre>print(42)</pre>&lt;/answer2&gt;결과는?`);
    expect(matchesRenderedCode(node, prompt)).toBe(true);
    expect(matchesRenderedCode(node, prompt.replace('42', '43'))).toBe(false);
    expect(matchesRenderedCode(node, prompt.replace('</answer2>', '</answer1>'))).toBe(false);
    expect(matchesRenderedCode(node, prompt.replace('결과는?', ''))).toBe(false);
  },
);

test('언어가 섞여도 닫는 경계의 언어명과 내부 백틱은 코드로 유지한다', () => {
  const prompt = '````ts\nconst x = `a`\n```\n````\n```python\nprint(42)\n```';
  const node = answer('TS<pre>const x = `a`\n```</pre><pre>print(42)</pre>');
  expect(matchesRenderedCode(node, prompt)).toBe(true);
  expect(matchesRenderedCode(node, `${prompt}python`)).toBe(false);
  expect(matchesRenderedCode(node, prompt.replace('`a`', 'a'))).toBe(false);
});

test('언어명이 코드 시작 부분과 겹쳐도 본문을 유지한다', () => {
  const prompt = '```c\nchar x;\n```';
  expect(matchesRenderedCode(answer('<pre>char x;</pre>'), prompt)).toBe(true);
  expect(matchesRenderedCode(answer('C<pre>char x;</pre>'), prompt)).toBe(true);
});

test('ChatGPT 편집기와 일반 코드의 언어명, 빈 줄, 들여쓰기를 보존한다', () => {
  const response = answer(
    '<div><div><svg></svg><div>Python</div><button>복사</button></div><div><div class="cm-announced"></div><div class="chatgpt-code-scrollport"><div class="cm-content"><div class="cm-line">def f():</div><div class="cm-line"><br></div><div class="cm-line">    return 2</div></div></div></div></div>' +
      '<div><div><div>TypeScript</div></div><div class="chatgpt-code-scrollport"><pre><code>const x = 2;</code></pre></div></div><p>끝</p>',
  );
  Object.defineProperty(response, 'innerText', { value: 'Python TypeScript 끝' });
  const markdown = chatgpt.readResponse(response)?.markdown;
  expect(markdown).toContain('```Python\ndef f():\n\n    return 2\n```');
  expect(markdown).toContain('```TypeScript\nconst x = 2;\n```');
  expect(markdown).toMatch(/끝$/);
});
