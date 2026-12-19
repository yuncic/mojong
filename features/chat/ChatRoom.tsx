import { useRef } from 'react';
import { useRoom } from './useRoom';
import { createRoster } from './roster';
import { useComposer } from './useComposer';
import { RoomHeader, Participants, Welcome } from './RoomLayout';
import { MessageLog, RoomStatus } from './MessageLog';
import { ChatComposer } from './ChatComposer';
import styles from './ChatRoom.module.css';

export default function ChatRoom({ fullPage = false }: { fullPage?: boolean }) {
  const { state, phase, send } = useRoom();
  const online = phase === 'online';
  const roster = createRoster(state);
  const pinnedRef = useRef(true);
  const composer = useComposer(state, roster, send, () => {
    pinnedRef.current = true;
  });

  return (
    <main className={fullPage ? `${styles.panel} ${styles.page}` : styles.panel}>
      <RoomHeader fullPage={fullPage} />
      <Participants
        roster={roster}
        mention={composer.mention}
        fullPage={fullPage}
        discussing={Boolean(state.discussion)}
        selected={composer.plan.draft.selected}
        openTab={online ? (member) => send({ type: 'openTab', member }) : undefined}
      />
      <MessageLog rows={state.rows} busy={state.busy} pinnedRef={pinnedRef}>
        <Welcome fullPage={fullPage} online={online} roster={roster} choose={composer.compose} />
      </MessageLog>
      <RoomStatus phase={phase} fullPage={fullPage} room={state} />
      <ChatComposer
        room={state}
        online={online}
        roster={roster}
        composer={composer}
        send={send}
        showShortcuts={!fullPage}
      />
    </main>
  );
}
