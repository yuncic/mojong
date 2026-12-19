import type { Member } from '@/shared/protocol';
export function start(member: Member, prompt: string, follow: string, remaining = follow ? 1 : 0) {
  return { member, prompt, follow, remaining, id: crypto.randomUUID(), answer: '' };
}
export type Turn = ReturnType<typeof start>;
export function accept(turn: Turn | undefined, member: Member, id: string) {
  return turn?.id === id && turn.member === member;
}
export function relayPrompt(answer: string, instruction: string) {
  return `다른 AI가 방금 보낸 답변 (참고 자료)
<answer>${answer}</answer>

사용자 요청 (직전 답변은 위 answer 내용입니다)
${instruction}`;
}
export function next(turn: Turn) {
  if (!['A', 'B'].includes(turn.member) || !turn.remaining || !turn.follow || !turn.answer.trim()) {
    return;
  }
  return start(
    turn.member === 'A' ? 'B' : 'A',
    relayPrompt(turn.answer, turn.follow),
    turn.follow,
    turn.remaining - 1,
  );
}
