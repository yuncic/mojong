import { expect, test } from 'vitest';
import { readPicks } from '@/features/chat/garden/characterStorage';
import { resolveChoices } from '@/features/chat/garden/characters';

test('중복된 이전 선택은 한 명만 유지하고 다른 AI의 유효한 선택은 보존한다', () => {
  const choices = resolveChoices(
    readPicks({
      'garden.character.A': '무',
      'garden.character.B': '무',
      'garden.character.C': '물망초',
      'garden.character.D': '없는 캐릭터',
    }),
  );
  expect(choices.A).toBe('무');
  expect(choices.C).toBe('물망초');
  expect(choices).not.toHaveProperty('D');
  expect(new Set(Object.values(choices)).size).toBe(3);
});
test('처음에는 AI마다 다른 기본 캐릭터를 보여 준다', () => {
  expect(resolveChoices({})).toEqual({ A: '새싹', B: '물망초', C: '튤립' });
});

test('예전 기본 배정은 잠그지 않고 사용자가 고른 배추만 유지한다', () => {
  const picks = readPicks({
    'garden.character.A': '배추',
    'garden.character.B': '물망초',
    'garden.character.C': '튤립',
    'garden.character.D': '블루베리',
  });
  expect(picks).toEqual({ A: '배추' });
  expect(resolveChoices({ ...picks, A: '물망초' })).toEqual({
    A: '물망초',
    B: '새싹',
    C: '튤립',
  });
  expect(readPicks({ 'garden.picks': { B: '물망초' } })).toEqual({ B: '물망초' });
});

test('지원이 끝난 AI의 선택은 블루베리를 잠그지 않는다', () => {
  expect(readPicks({ 'garden.picks': { D: '블루베리', C: '블루베리' } })).toEqual({
    C: '블루베리',
  });
});
