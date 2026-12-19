import { test, expect } from 'vitest';
import {
  type Debate,
  debatePrompt,
  finishSpeech,
  splitSpeech,
  wantsDebate,
} from '../features/chat/debate';
import { command, request, type Member } from '../shared/protocol';
test('토론 요청과 일반 질문을 구분하고 참여자를 검증한다', () => {
  expect(
    wantsDebate('너네끼리 요즘 AI시대의 전망에 대해 토론해봐 2050년에는 어떤 현상이 올지'),
  ).toBe(true);
  expect(wantsDebate('토론하지 마')).toBe(false);
  expect(wantsDebate('토론이란?')).toBe(false);
  expect(
    command.safeParse({ type: 'debate', topic: 'x', speakers: ['A', 'B', 'C', 'D'] }).success,
  ).toBe(true);
  for (const speakers of [['A'], ['A', 'A'], ['A', 'E']])
    expect(command.safeParse({ type: 'debate', topic: 'x', speakers }).success).toBe(false);
});
test('추천을 우선하고 중복과 외부 추천을 거부하며 8회에 종료한다', () => {
  const d: Debate = {
    topic: 'x'.repeat(512),
    speakers: ['A', 'B', 'C', 'D'],
    names: { A: 'ChatGPT', B: 'Gemini', C: 'Claude', D: 'Muse' },
    history: [],
  };
  let m: Member | undefined = 'A';
  for (const expected of ['C', 'B', 'D', 'C', 'A', 'B', 'D', undefined]) {
    const prompt = debatePrompt(d, m!);
    expect(request.safeParse({ type: 'start', id: crypto.randomUUID(), prompt }).success).toBe(
      true,
    );
    if (d.history.length) expect(prompt).toContain('발언 내용');
    const result: NonNullable<ReturnType<typeof finishSpeech>> = finishSpeech(
      d,
      m!,
      `내용${'가'.repeat(500)} NEXT=C`,
    )!;
    expect(result.text).not.toContain('NEXT');
    m = result.next;
    expect(m).toBe(expected);
  }
});
test('부분 제어문과 잘못된 추천은 발언에 섞이지 않는다', () => {
  expect(splitSpeech('답변 NEX').text).toBe('답변');
  expect(splitSpeech('답변 NEXT=A NEXT=B').suggested).toBe('B');
  expect(splitSpeech('답변 NEXT=Z').text).toBe('답변');
});
test('사용자가 말한 직후에는 직접 답하고 다음 발언에서도 관점을 유지한다', () => {
  const d: Debate = {
    topic: '2050년 전망',
    speakers: ['A', 'B'],
    names: { A: 'ChatGPT', B: 'Gemini' },
    history: [{ member: 'A', text: '자동화' }],
    comments: [
      { after: 1, text: '농촌에서는?' },
      { after: 1, text: '이동 진료는?' },
    ],
  };
  const prompt = debatePrompt(d, 'B');
  expect(prompt).toContain('직접 답하고');
  expect(prompt).toContain('농촌에서는? / 이동 진료는?');
  expect(finishSpeech(d, 'B', '진료 버스 NEXT=A')?.next).toBe('A');
  expect(debatePrompt(d, 'A')).toContain('최근 사용자 발언 이동 진료는?');
  expect(debatePrompt(d, 'A')).not.toContain('직접 답하고');
});
test('긴 토론의 마지막 발언에도 사용자 메시지를 포함한다', () => {
  const d: Debate = {
    topic: '주'.repeat(512),
    speakers: ['A', 'B', 'C', 'D'],
    names: { A: 'ChatGPT', B: 'Gemini', C: 'Claude', D: 'Muse' },
    history: Array.from({ length: 7 }, () => ({ member: 'A', text: '가'.repeat(600) })),
    comments: [
      { after: 7, text: '나'.repeat(512) },
      { after: 7, text: '라'.repeat(509) },
    ],
  };
  const prompt = debatePrompt(d, 'D');
  expect(prompt.length).toBeLessThanOrEqual(4096);
  expect(prompt).toContain('라'.repeat(509));
});
test('토론 제어에는 토론 ID가 필요하며 빈 의견을 허용하지 않는다', () => {
  const id = crypto.randomUUID();
  for (const type of ['pause', 'resume', 'join']) {
    expect(command.safeParse({ type, id, message: '의견' }).success).toBe(true);
    expect(command.safeParse({ type, message: '의견' }).success).toBe(false);
  }
  expect(command.safeParse({ type: 'join', id, message: ' ' }).success).toBe(false);
});
