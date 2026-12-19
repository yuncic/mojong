import { expect, test } from 'vitest';
import { accept, next, start } from '../features/chat/turn';
import { command, reply } from '../shared/protocol';
test('멘션과 탭 응답 형식을 검증한다', () => {
  expect(command.safeParse({ type: 'ask', message: '@C hello', follow: 'repeat' }).success).toBe(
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
