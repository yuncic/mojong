import { expect, test } from 'vitest';
import { createRoster } from '@/features/chat/roster';
import { planSubmission } from '@/features/chat/submission';
import { command, type Room } from '@/shared/protocol';

function connectedRoom(): Room {
  return {
    peers: {
      A: { model: 'ChatGPT', ready: true },
      B: { model: 'Gemini', ready: true },
      C: { model: 'Claude', ready: false, error: '연결 실패' },
    },
    rows: [],
    active: [],
    busy: false,
    notice: '',
  };
}

function submit(room: Room, message: string, follow = false) {
  const plan = planSubmission(room, createRoster(room), message, {
    follow,
    rounds: 2,
    instruction: '반박해 봐',
  });
  if (plan.command) expect(command.safeParse(plan.command).success).toBe(true);
  return plan.command;
}

test('응답 중인 AI는 화단과 전체 대상에는 남고 개별 전송 후보에서 빠진다', () => {
  const room = connectedRoom();
  room.active = ['A'];
  room.busy = true;
  const roster = createRoster(room);
  expect(roster.connected).toEqual(['A', 'B']);
  expect(roster.ready).toEqual(['B']);
  expect(roster.participants.map((person) => person.status)).toEqual([
    '응답 중',
    '중계 연결됨',
    '연결 실패',
  ]);
  expect(submit(room, '안녕')).toBeUndefined();
  expect(submit(room, '@ChatGPT 안녕')).toBeUndefined();
  expect(submit(room, '@Gemini 안녕')).toMatchObject({ type: 'ask', message: '@B 안녕' });
  expect(submit(room, '@Gemini 안녕', true)).toBeUndefined();
});

test('전체 질문, 번갈아 답하기, 그룹 토론을 구분한다', () => {
  const room = connectedRoom();
  expect(submit(room, '안녕')).toMatchObject({ type: 'ask', message: '@A @B 안녕', rounds: 0 });
  expect(submit(room, '@Gemini 안녕', true)).toMatchObject({
    type: 'ask',
    follow: '반박해 봐',
    rounds: 2,
  });
  expect(submit(room, '@ChatGPT 미래를 토론해 봐')).toMatchObject({ type: 'ask' });
  expect(submit(room, '미래를 토론해 봐')).toEqual({
    type: 'debate',
    speakers: ['A', 'B'],
    topic: '미래를 토론해 봐',
  });
  expect(submit(room, '@Claude @Gemini 미래를 토론해 봐')).toBeUndefined();
});

test('토론 중에는 본문을 그대로 전달하고 구분자를 포함해 30,000자까지만 허용한다', () => {
  const room = connectedRoom();
  const message = '@Gemini 내 생각은 달라';
  const id = '2387de5d-ecec-4b45-8d21-8561428f936c';
  room.discussion = {
    id,
    pending: 30_000 - message.length - 3,
    closing: false,
    paused: true,
    participants: 'ChatGPT, Gemini',
  };
  expect(submit(room, message)).toEqual({ type: 'join', id, message });
  expect(submit(room, `${message}!`)).toBeUndefined();
  room.discussion.closing = true;
  expect(submit(room, message)).toBeUndefined();
});

test('이미지를 단독으로 붙여넣거나 토론 문구를 적어도 확인한 대상에게 일반 질문으로만 보낸다', () => {
  const room = connectedRoom();
  const image = { type: 'image/png', base64: 'YWJj' } as const;
  const plan = (message: string) =>
    planSubmission(
      room,
      createRoster(room),
      message,
      { follow: false, rounds: 0, instruction: '' },
      image,
    );
  expect(plan('')).toMatchObject({
    broadcast: true,
    command: { type: 'ask', image, message: '@A @B 이 이미지를 설명해 줘.' },
  });
  expect(plan('@Gemini')).toMatchObject({
    broadcast: false,
    command: { type: 'ask', image, message: '@B 이 이미지를 설명해 줘.' },
  });
  expect(plan('이걸 토론해 봐').command).toMatchObject({
    type: 'ask',
    image,
    message: '@A @B 이걸 토론해 봐',
  });
  expect(plan('@Claude 무슨 색?').command).toBeUndefined();
  expect(plan('@없는AI').command).toBeUndefined();
  const ask = plan('봐 줘').command;
  expect(command.safeParse(ask).success).toBe(true);
  for (const invalid of [
    { type: 'image/svg+xml', base64: 'YWJj' },
    { type: 'image/png', base64: '!@#?' },
    { type: 'image/png', base64: 'AAAA'.repeat(1800000) },
  ]) {
    expect(command.safeParse({ ...ask, image: invalid }).success).toBe(false);
  }
});

test('한도 초과 시 멘션과 후속 질문을 포함한 원문 일부만 전송하지 않는다', () => {
  const room = connectedRoom();
  const message = '@ChatGPT '.padEnd(30_000, '가');
  const instruction = '나'.repeat(10_000);
  const plan = (text: string, follow: string) =>
    planSubmission(room, createRoster(room), text, {
      instruction: follow,
      follow: true,
      rounds: 1,
    });
  expect(command.safeParse(plan(message, instruction).command).success).toBe(true);
  expect(plan(`${message}끝`, instruction).command).toBeUndefined();
  expect(plan(message, `${instruction}끝`).command).toBeUndefined();
  expect(
    command.safeParse({ type: 'ask', message: `@A ${'가'.repeat(30_001)}`, follow: '' }).success,
  ).toBe(false);
});
