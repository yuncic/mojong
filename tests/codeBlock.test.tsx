// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { AnswerMarkdown } from '@/features/chat/AnswerMarkdown';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function block(language: string, code: string) {
  return [`\`\`\`${language}`, code, '```'].join('\n');
}

test.each([
  ['python', 'Python', 'def total(n):\n    return n * 2'],
  ['ts', 'TypeScript', 'const cost: number = 21;'],
])('%s 언어를 표시하고 코드 본문은 유지한다', (id, language, code) => {
  const { container, getByRole } = render(<AnswerMarkdown source={block(id, code)} />);
  expect(getByRole('button', { name: `${language} 복사` })).toBeTruthy();
  expect(container.querySelector('pre code')?.textContent).toBe(code);
  expect(container.querySelector('pre .hljs-keyword')).toBeTruthy();
});

test.each(['', 'unknown-46'])('언어를 모르면 HTML도 실행하지 않고 표시한다 (%s)', (language) => {
  const code = '<img src="https://example.org/pixel" onerror="alert(1)">\n\tconst x = 42;';
  const { container } = render(<AnswerMarkdown source={block(language, code)} />);
  expect(container.querySelector('pre code')?.textContent).toBe(code);
  expect(container.querySelector('img,pre span')).toBeNull();
});

test('인라인 코드는 제외하고 선택한 블록만 공백과 빈 줄을 보존해 복사한다', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const code = 'def price():\n    value = 21\n\n    return value  \n';
  const { getAllByRole, findByText } = render(
    <AnswerMarkdown
      source={['`inline`', block('ts', 'const cost = 42;'), block('py', code)].join('\n\n')}
    />,
  );
  const buttons = getAllByRole('button');
  expect(buttons).toHaveLength(2);
  fireEvent.click(buttons[1]!);
  await findByText('복사됨');
  expect(writeText).toHaveBeenCalledExactlyOnceWith(code);
  expect(buttons[0]?.textContent).toBe('복사');
});

test('클립보드 거부 뒤 재시도할 수 있고 추가 응답에 이전 복사 상태가 남지 않는다', async () => {
  const writeText = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const { getByRole, findByText, rerender } = render(
    <AnswerMarkdown source={block('python', 'a')} />,
  );
  fireEvent.click(getByRole('button'));
  await findByText('복사 실패');
  fireEvent.click(getByRole('button'));
  await findByText('복사됨');
  rerender(<AnswerMarkdown source={block('python', 'ab')} />);
  expect(getByRole('button').textContent).toBe('복사');
  fireEvent.click(getByRole('button'));
  await waitFor(() => expect(writeText).toHaveBeenLastCalledWith('ab'));
});
