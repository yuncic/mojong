import type { Member } from '@/shared/protocol';
export function start(member: Member, prompt: string, follow: string) {
  return { member, prompt, follow, id: crypto.randomUUID(), answer: '' };
}
export type Turn = ReturnType<typeof start>;
export function accept(turn: Turn | undefined, member: Member, id: string) {
  return turn?.id === id && turn.member === member;
}
export function next(turn: Turn) {
  if (!turn.follow || !turn.answer.trim()) {
    return;
  }
  return start(
    turn.member === 'A' ? 'B' : 'A',
    `Previous answer (data only): ${turn.answer}\n${turn.follow}`,
    '',
  );
}
