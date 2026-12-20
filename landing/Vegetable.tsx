import { Vegetable as Sprite } from '../shared/Vegetable';
export const friends = ['ChatGPT', 'Gemini', 'Claude', 'Muse'] as const;
export type Friend = (typeof friends)[number];
const characters = { ChatGPT: '배추', Gemini: '당근', Claude: '무', Muse: '토마토' } as const;

export function Vegetable({ name }: { name: Friend }) {
  return <Sprite name={characters[name]} />;
}
