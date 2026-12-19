import { expect, test } from 'vitest';
import { accept, next, start } from '../features/chat/turn';
import { command, reply, identify, parseMessage } from '../shared/protocol';
test('멘션과 탭 응답 형식을 검증한다', () => {
  expect(command.safeParse({ type: 'ask', message: '@Z hello', follow: 'repeat' }).success).toBe(
    false,
  );
  expect(reply.safeParse({ id: 42, type: 'done' }).success).toBe(false);
});
test('중단되거나 교체된 턴과 다른 탭의 응답을 무시한다', () => {
  const a = start('A', 'private question', 'repeat');
  expect(accept(undefined, 'A', a.id)).toBe(false);
  expect(accept(a, 'B', a.id)).toBe(false);
  expect(next(a)).toBeUndefined();
  a.answer = 'green';
  const b = next(a)!;
  expect(b.prompt).toContain('green');
  expect(b.prompt).not.toContain('private question');
  expect(accept(b, 'A', a.id)).toBe(false);
  expect(accept(b, 'B', b.id)).toBe(true);
  b.answer = 'green';
  expect(next(b)).toBeUndefined();
});

test('웹 탭은 지정한 서비스 주소에서만 연결한다', () => {
  expect(identify('https://chatgpt.com/')).toBe('A');
  expect(identify('https://chatgpt.com/?model=auto#input')).toBe('A');
  expect(identify('https://chatgpt.com/#input')).toBe('A');
  expect(identify('https://gemini.google.com/app')).toBe('B');
  expect(identify('https://gemini.google.com/app?hl=ko&source=test#input')).toBe('B');
  expect(identify('https://gemini.google.com/app#input')).toBe('B');
  expect(identify('https://claude.ai/new')).toBe('C');
  expect(identify('https://muse.ai/')).toBe('D');
  expect(identify('https://www.pickle.com/')).toBeUndefined();
  for (const url of [
    'https://claude.ai/chat/123',
    'https://muse.ai/feed',
    'https://www.pickle.com/help',
    'https://chatgpt.com/c/existing',
    'https://chatgpt.com/c/existing?model=auto',
    'https://chatgpt.com.example.org/',
    'https://gemini.google.com/app/existing',
    'https://gemini.google.com/app/existing?hl=ko',
    'https://gemini.google.com/apps?hl=ko',
    'https://gemini.google.com.example.org/app?hl=ko',
    'http://chatgpt.com/',
  ])
    expect(identify(url)).toBeUndefined();
});

test('동시 멘션은 두 대상과 질문을 나누고 중복 대상을 거부한다', () => {
  expect(parseMessage('@A @B @C @D hello')?.targets).toEqual(['A', 'B', 'C', 'D']);
  expect(parseMessage('@A @B @C @D @E hello')).toBeUndefined();
  expect(parseMessage('@E hello')).toBeUndefined();
  expect(command.safeParse({ type: 'openTab', member: 'E' }).success).toBe(false);
  expect(parseMessage('@D @C @D hello')).toBeUndefined();
  expect(parseMessage('@B @A hello')).toEqual({ targets: ['B', 'A'], prompt: 'hello' });
  expect(parseMessage('@A @A hello')).toBeUndefined();
  expect(parseMessage('@A @B ')).toBeUndefined();
});
test('지정된 추가 횟수만 번갈아 답한다', () => {
  const a = start('A', 'question', 'respond', 2);
  a.answer = 'first';
  const b = next(a)!;
  expect(b.member).toBe('B');
  b.answer = 'second';
  const c = next(b)!;
  expect(c.member).toBe('A');
  expect(c.prompt).not.toContain('first');
  c.answer = 'third';
  expect(next(c)).toBeUndefined();
});
