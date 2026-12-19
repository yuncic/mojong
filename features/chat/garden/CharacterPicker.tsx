import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { members, type Member } from '@/shared/protocol';
import { Plant } from './Plant';
import { characters, type Character, type Choices } from './characters';
import { watchChoices, selectCharacter } from './characterStorage';
import styles from './CharacterPicker.module.css';

export function useCharacters() {
  const [choices, setChoices] = useState<Partial<Choices>>({});
  useEffect(() => watchChoices(setChoices), []);
  return choices;
}

export function CharacterButton({
  label,
  value,
  onClick,
}: {
  label: string;
  value: Character;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.trigger}
      aria-label={`${label} 캐릭터 변경, 현재 ${value}`}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      <Plant name={value} />
      {value} <span aria-hidden="true">⌄</span>
    </button>
  );
}

export function CharacterPicker({
  member,
  names,
  choices,
  onClose,
}: {
  member: Member;
  names: Record<Member, string>;
  choices: Partial<Choices>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function choose(name: Character) {
    setSaving(true);
    try {
      if (await selectCharacter(member, name)) dialog.current?.close();
      else setError('다른 화면에서 먼저 선택했어요. 다른 캐릭터를 골라 주세요.');
    } catch {
      setError('캐릭터를 저장하지 못했어요. 다시 선택해 주세요.');
    } finally {
      setSaving(false);
    }
  }
  return createPortal(
    <dialog
      ref={dialog}
      className={styles.picker}
      aria-label={`${names[member]} 캐릭터 선택`}
      onClose={onClose}
    >
      <header>
        <strong>{names[member]} 캐릭터 선택</strong>
        <button type="button" aria-label="닫기" onClick={() => dialog.current?.close()}>
          ×
        </button>
      </header>
      <div>
        {characters.map((name) => {
          const owner = members.find((id) => choices[id] === name);
          const current = member === owner;
          const status = current ? '✓ 선택됨' : owner ? '사용 중' : '';
          return (
            <button
              key={name}
              type="button"
              disabled={!!owner || saving}
              aria-pressed={current}
              aria-label={status ? `${name}, ${current ? '선택됨' : '사용 중'}` : name}
              onClick={() => void choose(name)}
            >
              <Plant name={name} />
              {name}
              <small>{status}</small>
            </button>
          );
        })}
      </div>
      {Object.keys(choices).some((id) => id !== member) && (
        <p>이미 선택한 캐릭터는 중복으로 고를 수 없어요.</p>
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>,
    document.body,
  );
}
