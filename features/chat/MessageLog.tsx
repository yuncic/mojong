import { memo, useEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { Room } from '@/shared/protocol';

type LogProps = {
  rows: Room['rows'];
  busy: boolean;
  pinnedRef: RefObject<boolean>;
  children: ReactNode;
};

const Message = memo(({ name, text, handoff }: Room['rows'][number]) => {
  return (
    <article data-speaker={name[0]}>
      <b>{name}</b>
      <p>{text}</p>
      {handoff && <small>{handoff}</small>}
    </article>
  );
});

export function MessageLog({ rows, busy, pinnedRef, children }: LogProps) {
  const log = useRef<HTMLDivElement>(null);
  const lastRow = rows.at(-1);
  useEffect(() => {
    if (pinnedRef.current) log.current?.scrollTo(0, log.current.scrollHeight);
  }, [lastRow?.text, lastRow?.handoff, rows.length, pinnedRef]);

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
        <Message key={index} {...row} text={row.text || (busy ? '…' : '응답 없음')} />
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
