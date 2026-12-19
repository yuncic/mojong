import { members, type Member, type Room } from './protocol';

export type Names = Record<Member, string>;
export function memberNames(peers: Room['peers']): Names {
  const names: Names = { A: 'ChatGPT', B: 'Gemini', C: 'Claude', D: 'Muse' };
  for (const id of members) {
    const model = peers[id]?.model;
    if (!model) continue;
    if (model === '테스트') {
      names[id] = `테스트${members.indexOf(id) + 1}`;
      continue;
    }
    names[id] = model.split(' ')[0] ?? model;
  }
  return names;
}
