import { expect, test } from 'vitest';
import { classifyFailure } from '@/adapters/web/failures';

test.each([
  ['The message you submitted was too long', 'inputLength'],
  ['프롬프트가 너무 깁니다.', 'inputLength'],
  ['Your message will exceed the length limit for this chat', 'contextLength'],
  ['대화가 너무 길어졌습니다.', 'contextLength'],
  ['5-hour limit reached', 'usageLimit'],
  ['사용량 한도에 도달했습니다.', 'usageLimit'],
  ['Please sign in to continue', 'login'],
  ['Network error', 'network'],
  ['Something went wrong', 'service'],
  ['한도에 도달하여 다른 모델로 전환합니다.', undefined],
  ['잠시 기다려 주세요.', undefined],
])('서비스 알림 분류 %s', (message, reason) => {
  expect(classifyFailure(message)).toBe(reason);
});
