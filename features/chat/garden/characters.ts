import { members, type Member } from '@/shared/protocol';
import type { VegetableName } from '@/shared/Vegetable';
export const defaults = { A: '새싹', B: '물망초', C: '튤립' } as const;
export type Character = (typeof defaults)[keyof typeof defaults] | '블루베리' | VegetableName;
export const characters: Character[] = [
  ...Object.values(defaults),
  '블루베리',
  '배추',
  '당근',
  '무',
  '토마토',
];

export type Choices = Record<Member, Character>;
export type Picks = Partial<Choices>;
// 직접 선택한 모습이 우선이다. 남은 자리는 겹치지 않게 임시로 채운다.
export function resolveChoices(picks: Picks): Choices {
  const result = { ...picks };
  const taken = new Set(Object.values(picks));
  for (const member of members) {
    if (!result[member] && !taken.has(defaults[member])) {
      result[member] = defaults[member];
      taken.add(defaults[member]);
    }
  }
  for (const member of members) {
    if (result[member]) continue;
    const available = characters.find((name) => !taken.has(name));
    if (!available) throw new Error('선택 가능한 캐릭터가 없어요.');
    result[member] = available;
    taken.add(available);
  }
  return result as Choices;
}
