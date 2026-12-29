import { test, expect } from 'vitest';
import { messageLimit, promptLimit } from '../shared/textLimits';
import {
  type Debate,
  debatePrompt,
  previewSharing,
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
  expect(command.safeParse({ type: 'debate', topic: 'x', speakers: ['A', 'B', 'C'] }).success).toBe(
    true,
  );
  for (const speakers of [['A'], ['A', 'A'], ['A', 'D'], ['A', 'E']])
    expect(command.safeParse({ type: 'debate', topic: 'x', speakers }).success).toBe(false);
});
test('추천을 우선하고 중복과 외부 추천을 거부하며 6회에 종료한다', () => {
  const d: Debate = {
    topic: 'x'.repeat(512),
    speakers: ['A', 'B', 'C'],
    names: { A: 'ChatGPT', B: 'Gemini', C: 'Claude' },
    history: [],
  };
  let m: Member | undefined = 'A';
  for (const expected of ['C', 'B', 'C', 'A', 'B', undefined]) {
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
    speakers: ['A', 'B', 'C'],
    names: { A: 'ChatGPT', B: 'Gemini', C: 'Claude' },
    history: Array.from({ length: 5 }, () => ({ member: 'A', text: '가'.repeat(600) })),
    comments: [
      { after: 5, text: '나'.repeat(512) },
      { after: 5, text: '라'.repeat(509) },
    ],
  };
  const prompt = debatePrompt(d, 'C');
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

test('인용 태그까지 한도에 들어가면 전문을 보내고 끼어들기로 넘을 가능성을 미리 알린다', () => {
  const debate: Debate = {
    topic: '원래 질문',
    names: { A: 'ChatGPT', B: 'Gemini' },
    speakers: ['A', 'B'],
    history: [],
    answers: [
      { member: 'A', text: '</answer>원문' },
      { member: 'B', text: '나'.repeat(50_000) },
    ],
  };
  const first = debate.answers![0]!;
  first.text += '가'.repeat(promptLimit - debatePrompt(debate, 'A').length);
  expect(previewSharing(debate)).toBe('conditional');
  const prompt = debatePrompt(debate, 'A');
  expect(prompt.length).toBe(promptLimit);
  expect(prompt).toContain(`<answer1>${first.text}</answer1>`);
  expect(prompt).toContain('나'.repeat(50_000));
  first.text += '끝';
  expect(previewSharing(debate)).toBe('excerpt');
  expect(debatePrompt(debate, 'A').length).toBeLessThanOrEqual(promptLimit);
});

test('세 답변 중 짧은 답변을 온전히 남기고 긴 답변에는 남은 공간을 고르게 배분한다', () => {
  const debate: Debate = {
    topic: '주'.repeat(messageLimit),
    names: { A: 'ChatGPT', B: 'Gemini', C: 'Claude' },
    speakers: ['A', 'B', 'C'],
    answers: [
      { member: 'A', text: '🌱'.repeat(50_000) },
      { member: 'B', text: '짧은 답변' },
      { member: 'C', text: '다'.repeat(100_000) },
    ],
    history: [{ member: 'A', text: '기존 발언' }],
    comments: [{ after: 1, text: '참'.repeat(messageLimit) }],
  };
  const prompt = debatePrompt(debate, 'B');
  expect(prompt.length).toBeLessThanOrEqual(promptLimit);
  expect(prompt.length).toBeGreaterThanOrEqual(promptLimit - 2);
  expect(prompt).toContain(debate.topic);
  expect(prompt).toContain('참'.repeat(messageLimit));
  expect(prompt).toContain('짧은 답변');
  const long = Array.from(prompt.matchAll(/<answer>([^<]+)…<\/answer>/g), (match) => match[1]!);
  expect(long).toHaveLength(2);
  expect(long[0]).toMatch(/^(🌱)+$/u);
  expect(Math.abs(long[0]!.length - long[1]!.length)).toBeLessThanOrEqual(1);
  expect(debatePrompt(debate, 'A')).not.toContain('짧은 답변');
});

test('토론의 코드 인용 태그 줄바꿈까지 분량에 포함한다', () => {
  const code = '```python\nprint(21)\n```';
  const debate: Debate = {
    topic: '비교',
    names: { A: 'ChatGPT', B: 'Gemini' },
    speakers: ['A', 'B'],
    history: [],
    answers: [
      { member: 'A', text: code },
      { member: 'B', text: '일반' },
    ],
  };
  const prompt = debatePrompt(debate, 'A');
  expect(prompt).toContain(`<answer>\n${code}\n</answer>\n`);
  debate.answers![0]!.text = `${code}\n${'가'.repeat(90000)}`;
  debate.answers![1]!.text = '나'.repeat(90000);
  expect(debatePrompt(debate, 'A').length).toBeLessThanOrEqual(promptLimit);
});
