import { members, type Member } from '@/shared/protocol';
import type { Names } from '@/shared/memberNames';

function lookup(token: string, names: Names) {
  return (
    members.find((id) => names[id].toLowerCase() === token.toLowerCase()) ??
    members.find((id) => id === token)
  );
}

// 공백으로 구분된 멘션만 해석한다. 이메일은 본문에 그대로 남긴다.
export function readDraft(text: string, names: Names) {
  const selected: Member[] = [];
  let invalid = false;
  const prompt = text
    .replace(/(^|\s)@([^\s]*)/gu, (_, _space: string, token: string) => {
      const id = lookup(token, names);
      if (!id || selected.includes(id)) invalid = true;
      else selected.push(id);
      return _space === '\n' ? '\n' : '';
    })
    .trim();
  return { selected, prompt, invalid };
}

export function routeDraft(draft: ReturnType<typeof readDraft>, connected: Member[]) {
  const { selected, prompt, invalid } = draft;
  const targets = selected.length ? selected : connected;
  if (invalid || !prompt || !targets.length || targets.some((id) => !connected.includes(id)))
    return;
  return { targets, prompt, message: `${targets.map((id) => `@${id}`).join(' ')} ${prompt}` };
}

export function mentionAt(text: string, caret: number, names: Names, ready: Member[]) {
  const match = /(?:^|\s)@([^\s@]*)$/u.exec(text.slice(0, caret));
  if (!match) return;
  const query = match[1]!;
  const start = caret - query.length - 1;
  const end = caret + text.slice(caret).match(/^\S*/)![0].length;
  const before = text.slice(0, start);
  const after = text.slice(end);
  const { selected } = readDraft(before + after, names);
  const options = ready.filter(
    (id) => !selected.includes(id) && names[id].toLowerCase().startsWith(query.toLowerCase()),
  );
  return { before, after, options };
}
