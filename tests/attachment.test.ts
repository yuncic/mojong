import { expect, test } from 'vitest';
import { attachmentSchema, attachmentType, maxAttachmentBytes } from '@/shared/attachment';
import { planSubmission } from '@/features/chat/submission';
import { createRoster } from '@/features/chat/roster';
import type { Room } from '@/shared/protocol';

test('문서 MIME이 비어 있거나 일반 형식이어도 확장자로 판별한다', () => {
  for (const [name, type] of [
    ['관찰.PDF', 'application/pdf'],
    ['관찰.txt', 'text/plain'],
    ['관찰.md', 'text/markdown'],
    ['관찰.csv', 'text/csv'],
  ]) {
    expect(attachmentType({ name: name!, type: '' })).toBe(type);
    expect(attachmentSchema.safeParse({ name, type, base64: 'YWJj' }).success).toBe(true);
  }
  expect(attachmentType({ name: '파일.exe', type: 'application/octet-stream' })).toBeUndefined();
});

test('파일 경로, 이름 없는 문서, 용량 초과와 잘못된 인코딩을 거부한다', () => {
  const file = { name: 'sample.pdf', type: 'application/pdf', base64: 'YWJj' };
  for (const change of [
    { name: '../sample.pdf' },
    { name: undefined },
    { base64: 'not base64' },
    { base64: Buffer.alloc(maxAttachmentBytes + 1).toString('base64') },
  ]) {
    expect(attachmentSchema.safeParse({ ...file, ...change }).success).toBe(false);
  }
  expect(attachmentSchema.safeParse({ type: 'image/png', base64: 'YWJj' }).success).toBe(true);
});

test('문서만 보내면 기본 질문을 채우고 멘션 없는 전송 확인 대상으로 분류한다', () => {
  const room: Room = {
    peers: { A: { model: 'ChatGPT', ready: true }, B: { model: 'Gemini', ready: true } },
    rows: [],
    active: [],
    busy: false,
    notice: '',
  };
  const image = { name: 'sample.pdf', type: 'application/pdf', base64: 'YWJj' } as const;
  const plan = planSubmission(
    room,
    createRoster(room),
    '',
    { follow: false, rounds: 1, instruction: '' },
    image,
  );
  expect(plan.mode).toBe('ask');
  if (plan.mode !== 'ask') throw Error('파일 질문 분류 실패');
  expect(plan.broadcast).toBe(true);
  expect(plan.command).toMatchObject({
    type: 'ask',
    image,
    message: expect.stringContaining('이 파일의 내용을 설명해 줘.'),
  });
});
