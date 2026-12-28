import { memo, useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { members, type Room } from '@/shared/protocol';
import { memberNames } from '@/shared/memberNames';
import type { Character, Choices } from './garden/characters';
import { Plant } from './garden/Plant';
import { AnswerMarkdown } from './AnswerMarkdown';
import styles from './ChatRoom.module.css';

type LogProps = {
  choices: Choices;
  rows: Room['rows'];
  busy: boolean;
  pinnedRef: RefObject<boolean>;
  children: ReactNode;
};

// Previously saved rows only have the speaker's display name.
const defaultNames = memberNames({});
function characterFor(row: Room['rows'][number], choices: Choices) {
  const member = row.member ?? members.find((id) => row.name === `@${defaultNames[id]}`);
  return member ? choices[member] : undefined;
}

type MessageProps = Room['rows'][number] & { character?: Character };
const Message = memo(({ name, text, markdown, handoff, character }: MessageProps) => {
  return (
    <article data-speaker={name[0]}>
      <b className={character ? styles.author : undefined}>
        {character && <Plant name={character} />}
        {name.replace(/^@/, '')}
      </b>
      {character && markdown ? (
        <div className={styles.bubble}>
          <AnswerMarkdown source={markdown === true ? text : markdown} />
        </div>
      ) : (
        <p className={styles.bubble}>{text}</p>
      )}
      {handoff && <small>{handoff}</small>}
    </article>
  );
});

export function MessageLog({ rows, choices, busy, pinnedRef, children }: LogProps) {
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pinnedRef.current) log.current?.scrollTo(0, log.current.scrollHeight);
  }, [rows, pinnedRef]);

  return (
    <div
      role="log"
      ref={log}
      onScroll={(event) => {
        const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
        pinnedRef.current = scrollHeight - scrollTop - clientHeight < 64;
      }}
    >
      {rows.length === 0 && children}
      {rows.map((row, index) => (
        <Message
          key={index}
          {...row}
          character={characterFor(row, choices)}
          text={row.text || (busy ? '…' : '응답 없음')}
        />
      ))}
    </div>
  );
}

type StatusProps = {
  phase: 'connecting' | 'online' | 'offline';
  fullPage: boolean;
  room: Pick<Room, 'busy' | 'progress' | 'notice'>;
};

export function RoomStatus({ phase, fullPage, room }: StatusProps) {
  if (phase === 'offline')
    return (
      <footer role="status">
        연결이 끊겼어요.{' '}
        <button onClick={() => location.reload()}>{fullPage ? '탭' : '패널'} 다시 열기</button>
      </footer>
    );
  if (phase === 'connecting') return <footer role="status">다시 연결 중</footer>;
  return <footer role="status">{room.busy ? (room.progress ?? '응답 중') : room.notice}</footer>;
}
