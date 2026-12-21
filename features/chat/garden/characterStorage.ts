import { members, type Member } from '@/shared/protocol';
import { characters, defaults, type Character, type Picks } from './characters';
const storageKey = 'garden.picks';
const legacyKey = (member: Member) => `garden.character.${member}`;
const keys = [storageKey, ...members.map(legacyKey)];

// 이전 버전은 한 번 선택해도 모든 기본값을 함께 저장했다.
// 기본값과 같은 이전 기록은 임시 표시로 두고, 직접 바꾼 값만 유지한다.
export function readPicks(raw: Record<string, unknown>): Picks {
  const saved = raw[storageKey];
  const picks: Picks = {};
  const legacy = !saved || typeof saved !== 'object';
  for (const member of members) {
    const value = legacy ? raw[legacyKey(member)] : (saved as Record<string, unknown>)[member];
    if (legacy && value === defaults[member]) continue;
    const match = characters.find((name) => name === value);
    if (match && !Object.values(picks).includes(match)) picks[member] = match;
  }
  return picks;
}

export function watchChoices(notify: (picks: Picks) => void) {
  let version = 0;
  async function refresh() {
    const current = ++version;
    const raw = await browser.storage.local.get(keys);
    if (current === version) notify(readPicks(raw));
  }
  function onChange(changes: Record<string, unknown>) {
    if (keys.some((key) => key in changes)) void refresh();
  }
  browser.storage.local.onChanged.addListener(onChange);
  void refresh();
  return () => {
    version++;
    browser.storage.local.onChanged.removeListener(onChange);
  };
}

export function selectCharacter(member: Member, name: Character) {
  return navigator.locks.request('mojong-garden', async () => {
    const picks = readPicks(await browser.storage.local.get(keys));
    if (Object.values(picks).includes(name)) return false;
    await browser.storage.local.set({ [storageKey]: { ...picks, [member]: name } });
    return true;
  });
}
