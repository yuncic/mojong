import { Vegetable as Sprite } from '../shared/Vegetable';
export const friends = ['ChatGPT', 'Gemini', 'Claude'] as const;
export type Friend = (typeof friends)[number];
const characters = { ChatGPT: '배추', Gemini: '당근', Claude: '무' } as const;

export function Vegetable({ name }: { name: Friend }) {
  return <Sprite name={characters[name]} />;
}
