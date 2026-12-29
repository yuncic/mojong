import { expect, test } from 'vitest';
import { selectAnswer } from '@/adapters/web/answer';
import { reply } from '@/shared/protocol';
import { answerLimit } from '@/shared/textLimits';

test('서식 포함 10만 자까지 Markdown을 사용하고 초과하면 일반 텍스트 전문을 유지한다', () => {
  const text = `${'가'.repeat(answerLimit - 5)}끝`;
  const markdown = `**${text}**`;
  expect(selectAnswer({ text, markdown })).toEqual({ text: markdown, markdown: true });
  expect(selectAnswer({ text, markdown: `${markdown}!` })).toEqual({ text });
  expect(selectAnswer({ text, markdown: '' })).toEqual({ text });
});

test('일반 본문이 한도를 넘으면 짧은 변환본으로 초과를 숨기지 않는다', () => {
  const text = '가'.repeat(answerLimit + 1);
  const body = selectAnswer({ text, markdown: '가' });
  expect(body).toEqual({ text });
  expect(reply.safeParse({ type: 'snapshot', id: crypto.randomUUID(), ...body }).success).toBe(
    false,
  );
});

test('토론 발언에서 NEXT를 읽고 별도 서식 문자열은 새 이벤트에서 거절한다', () => {
  const text = '다음 NEXT=B';
  const markdown = '다음 **NEXT=B**';
  expect(selectAnswer({ text, markdown }, true)).toEqual({ text });
  expect(
    reply.safeParse({ type: 'snapshot', id: crypto.randomUUID(), text, markdown }).success,
  ).toBe(false);
});
