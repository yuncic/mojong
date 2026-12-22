import { expect, test } from 'vitest';
import { memberNames } from '@/shared/memberNames';
import { mentionAt, readDraft, routeDraft } from '@/features/chat/mentions';
import { command, parseMessage } from '@/shared/protocol';

const names = memberNames({});
test('멘션 없는 30,000자 메시지는 연결된 AI 전체를 대상으로 한다', () => {
  const text = '글'.repeat(30_000);
  const ask = routeDraft(readDraft(text, names), ['A', 'B', 'C'])!;
  expect(command.safeParse({ type: 'ask', message: ask.message, follow: '' }).success).toBe(true);
  expect(parseMessage(ask.message)).toEqual({ targets: ['A', 'B', 'C'], prompt: text });
  expect(routeDraft(readDraft('안녕', names), [])).toBeUndefined();
});
test('문장 중간의 이름과 여러 멘션을 해석하고 이메일은 유지한다', () => {
  expect(
    routeDraft(readDraft('안녕 @gemini @ChatGPT a@b.com', names), ['A', 'B', 'C']),
  ).toMatchObject({
    targets: ['B', 'A'],
    prompt: '안녕 a@b.com',
  });
});
test('미완성, 오타, 중복, 미연결 멘션은 전체에 전송하지 않는다', () => {
  for (const text of [
    '@',
    '  ',
    '@Gemini',
    '@ChatG 질문',
    '안녕 @Muse',
    '@D 질문',
    '@Gemini @Gemini 안녕',
  ])
    expect(routeDraft(readDraft(text, names), ['B'])).toBeUndefined();
});
test('커서 위치에서 이미 선택한 이름을 제외하고 검색한다', () => {
  expect(mentionAt('@Claude @c 질문', 10, names, ['A', 'C'])).toEqual({
    before: '@Claude ',
    after: ' 질문',
    options: ['A'],
  });
  expect(mentionAt('a@b', 3, names, ['B'])).toBeUndefined();
});
