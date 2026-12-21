import { useId, useState, type RefObject } from 'react';
import type { Member } from '@/shared/protocol';
import type { Names } from '@/shared/memberNames';
import { mentionAt } from './mentions';
import styles from './MentionInput.module.css';

type Props = {
  input: RefObject<HTMLTextAreaElement | null>;
  names: Names;
  ready: Member[];
  live: boolean;
  message: string;
  setMessage: (value: string) => void;
};

export function MentionInput({ input, names, ready, live, message, setMessage }: Props) {
  const listId = useId();
  const [cursor, setCursor] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const token = live || cursor === null ? undefined : mentionAt(message, cursor, names, ready);
  const options = token?.options ?? [];
  const current = options[index] ?? options[0];
  function track(el: HTMLTextAreaElement) {
    setCursor(el.selectionStart === el.selectionEnd ? el.selectionStart : null);
    setIndex(0);
  }
  function choose(id: Member) {
    if (!token) return;
    const prefix = `${token.before}@${names[id]} `;
    const next = prefix + token.after.replace(/^[ \t]+/, '');
    if (next.length > 512) return;
    setMessage(next);
    setCursor(null);
    queueMicrotask(() => {
      input.current?.focus();
      input.current?.setSelectionRange(prefix.length, prefix.length);
    });
  }
  return (
    <>
      <textarea
        rows={1}
        ref={input}
        role="combobox"
        aria-label="메시지"
        aria-autocomplete="list"
        autoComplete="off"
        aria-expanded={!!current}
        aria-controls={current ? listId : undefined}
        aria-activedescendant={current ? `${listId}-${current}` : undefined}
        placeholder={live ? '토론에 한마디 보태기' : '전체에게 보내기 또는 @로 선택'}
        maxLength={512}
        value={message}
        onChange={(e) => {
          setMessage(e.currentTarget.value);
          track(e.currentTarget);
        }}
        onClick={(e) => track(e.currentTarget)}
        onKeyUp={(e) => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) track(e.currentTarget);
        }}
        onBlur={() => setCursor(null)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter') {
            if (e.shiftKey) return;
            e.preventDefault();
            if (current) choose(current);
            else e.currentTarget.form?.requestSubmit();
            return;
          }
          if (!token) return;
          if (e.key === 'Escape') {
            e.preventDefault();
            setCursor(null);
            return;
          }
          if (!current) return;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setIndex(
              (options.indexOf(current) + (e.key === 'ArrowDown' ? 1 : -1) + options.length) %
                options.length,
            );
          } else if (e.key === 'Tab' && !e.shiftKey) {
            e.preventDefault();
            choose(current);
          }
        }}
      />
      {token &&
        (current ? (
          <ul id={listId} role="listbox" aria-label="연결된 AI" className={styles.menu}>
            {options.map((id) => (
              <li
                key={id}
                role="option"
                id={`${listId}-${id}`}
                aria-selected={id === current}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(id)}
              >
                <span>@{names[id]}</span>
                {id === current && <kbd aria-hidden="true">↵</kbd>}
              </li>
            ))}
          </ul>
        ) : (
          <span role="status" className={styles.menu}>
            {ready.length ? '선택할 수 있는 AI가 없어요.' : '지금 응답할 수 있는 AI가 없어요.'}
          </span>
        ))}
    </>
  );
}
