// @vitest-environment jsdom
import { cleanup, render, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { AnswerMarkdown } from '@/features/chat/AnswerMarkdown';
import { readMarkdownResponse } from '@/adapters/web/markdownResponse';
import { MessageLog } from '@/features/chat/MessageLog';
import { defaults } from '@/features/chat/garden/characters';
import type { Room } from '@/shared/protocol';

afterEach(cleanup);

test('답변 최상위에 바로 놓인 일반 텍스트도 참고 문구와 별표를 잃지 않는다', () => {
  const answer = document.createElement('div');
  answer.textContent = '[참고]: https://example.org\n*문자 그대로*';
  const result = readMarkdownResponse(answer)!;
  const { container } = render(<AnswerMarkdown source={result.markdown} />);
  expect(container.textContent).toBe(answer.textContent);
});

test('일반 div와 span의 참고 문구, 별표, 목록 기호를 문법으로 해석하지 않는다', () => {
  const answer = document.createElement('div');
  answer.innerHTML =
    '<div>[참고]: https://example.org</div><div><span>*문자 그대로*</span></div>' +
    '<div>1. 첫 항목</div><div>---</div><div>**금액**과 <strong>실제 강조</strong></div>';
  const result = readMarkdownResponse(answer)!;
  const { container, queryByRole } = render(<AnswerMarkdown source={result.markdown} />);
  expect(container.textContent).toContain('[참고]: https://example.org');
  expect(container.textContent).toContain('*문자 그대로*');
  expect(container.textContent).toContain('1. 첫 항목');
  expect(container.textContent).toContain('---');
  expect(queryByRole('heading')).toBeNull();
  expect(container.textContent).toContain('**금액**과 실제 강조');
  expect(container.querySelectorAll('strong')).toHaveLength(1);
  expect(container.querySelector('em')).toBeNull();
  expect(queryByRole('list')).toBeNull();
  expect(result.text).toContain('[참고]: https://example.org');
  expect(result.text).toContain('*문자 그대로*');
});

test('기호로 끝난 강조에 한글이 붙어도 글자와 강조 범위를 유지한다', () => {
  const answer = document.createElement('div');
  answer.innerHTML =
    '<p>할인은 <span><strong>10%</strong></span>입니다. <em>배송(무료)</em><span>예요.</span></p>' +
    '<p>조건은<b>(주말)</b>이에요. <code>**10%**입니다.</code></p>';
  const result = readMarkdownResponse(answer)!;
  const { container } = render(<AnswerMarkdown source={result.markdown} />);
  expect(container.querySelector('strong')?.textContent).toBe('10%');
  expect(container.querySelector('em')?.textContent).toBe('배송(무료)');
  expect(container.querySelector('p')?.textContent).toBe('할인은 10%입니다. 배송(무료)예요.');
  expect(container.querySelector('p:last-child strong')?.textContent).toBe('(주말)');
  expect(container.querySelector('code')?.textContent).toBe('**10%**입니다.');
  expect(result.text).toBe('할인은 10%입니다. 배송(무료)예요.\n조건은(주말)이에요. **10%**입니다.');
});

test('이미 렌더링된 견적의 리터럴, 코드와 숨긴 행을 구분한다', () => {
  const answer = document.createElement('div');
  answer.innerHTML = String.raw`<p>[참고]: https://example.org</p>
    <table><thead><tr><th>범위</th><th>품목</th></tr></thead>
    <tbody hidden><tr><td>내부용</td><td>비공개</td></tr></tbody>
    <tbody><tr><td>25~35만 원, 4~5일</td><td><code>a\b</code> | **A**</td></tr></tbody></table>`;
  const result = readMarkdownResponse(answer)!;
  expect(result.text).not.toContain('비공개');
  const { container, getByRole } = render(<AnswerMarkdown source={result.markdown} />);
  expect(container.textContent).toContain('[참고]: https://example.org');
  expect(getByRole('table').textContent).not.toContain('내부용');
  expect(getByRole('cell', { name: '25~35만 원, 4~5일' })).toBeTruthy();
  expect(getByRole('cell', { name: String.raw`a\b | **A**` })).toBeTruthy();
});

test('작성 중인 표와 코드가 완성되면 같은 말풍선에서 셀과 코드 원문을 읽을 수 있다', () => {
  const header = '| 업체 | 금액 |';
  const { queryByRole, getByRole, rerender, container } = render(
    <AnswerMarkdown source={header} />,
  );
  expect(queryByRole('table')).toBeNull();
  expect(container.textContent).toContain('금액');
  const partial = `${header}\n| --- | ---: |\n| 한빛 | 250`;
  rerender(<AnswerMarkdown source={partial} />);
  expect(within(getByRole('table')).getByRole('cell', { name: '250' })).toBeTruthy();
  const code = '\n\n```md\n**강조 아님**\n| A | B |\n| - | - |';
  const full = `${partial},000원 |${code}`;
  rerender(<AnswerMarkdown source={full} />);
  expect(container.querySelector('pre code')?.textContent).toContain('**강조 아님**');
  rerender(<AnswerMarkdown source={`${full}\n\`\`\`\n\n**비교 완료**`} />);
  expect(within(getByRole('table')).getByRole('cell', { name: '250,000원' })).toBeTruthy();
  expect(container.querySelector('strong')?.textContent).toBe('비교 완료');
  expect(container.querySelector('pre strong')).toBeNull();
});

test('HTML을 실행하거나 이미지를 불러오지 않고 안전한 웹 링크만 연다', () => {
  const source = [
    '<script>alert(1)</script><img src=x onerror=alert(1)>',
    '<iframe src="https://example.org"></iframe>',
    '![설명](https://example.org/track.png)',
    '[실행](javascript:alert(1)) [데이터](data:text/html,abc) [파일](file:///etc) [상대](/chat.html)',
    '[외부](//example.org) [안내](https://example.org/guide)',
  ].join('\n\n');
  const { container, getByRole } = render(<AnswerMarkdown source={source} />);
  expect(container.querySelector('script, iframe, img, [onerror]')).toBeNull();
  expect(container.textContent).toContain('설명');
  const link = getByRole('link');
  expect(link.textContent).toBe('안내');
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toBe('noopener noreferrer');
});

test('사용자 질문과 이전 기록의 문법은 그대로 두고 새 답변만 서식으로 표시한다', () => {
  const rows: Room['rows'] = [
    { name: '나', text: '**내 질문**' },
    { name: '@Claude', text: '**예전 답변**' },
    { member: 'B', name: '@Gemini', text: '제목\n내용', markdown: '## 제목\n\n> 내용' },
    { member: 'A', name: '@ChatGPT', text: '- **항목**', markdown: true },
  ];
  const { container, getByRole } = render(
    <MessageLog choices={defaults} rows={rows} busy={false} pinnedRef={{ current: false }}>
      시작
    </MessageLog>,
  );
  expect(container.textContent).toContain('**내 질문**');
  expect(container.textContent).toContain('**예전 답변**');
  expect(getByRole('heading').textContent).toBe('제목');
  expect(container.querySelector('blockquote')?.textContent?.trim()).toBe('내용');
  expect(getByRole('listitem').querySelector('strong')?.textContent).toBe('항목');
});

test('견적 범위의 물결표와 머리글을 벗어난 추가 금액도 보존한다', () => {
  const source = '25~35만 원, 4~5일\n\n| 업체 | 금액 |\n| --- | --- |\n| 한빛 | 배송 | 120,000원 |';
  const { container } = render(<AnswerMarkdown source={source} />);
  expect(container.textContent).toContain('25~35만 원, 4~5일');
  expect(container.textContent).toContain('120,000원');
  expect(container.querySelector('del')).toBeNull();
});
