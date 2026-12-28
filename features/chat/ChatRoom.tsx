import type { Member } from '@/shared/protocol';
import { useRef } from 'react';
import { useRoom } from './useRoom';
import { createRoster } from './roster';
import { useComposer } from './useComposer';
import { RoomHeader, Participants, Welcome } from './RoomLayout';
import { MessageLog, RoomStatus } from './MessageLog';
import { ChatComposer } from './ChatComposer';
import { useCharacters } from './garden/CharacterPicker';
import { resolveChoices } from './garden/characters';
import styles from './ChatRoom.module.css';

export default function ChatRoom({ fullPage = false }: { fullPage?: boolean }) {
  const { state, phase, send, submit } = useRoom();
  const online = phase === 'online';
  const openTab = (member: Member) => send({ type: 'openTab', member });
  const roster = createRoster(state);
  const picks = useCharacters();
  const choices = resolveChoices(picks);
  const pinnedRef = useRef(true);
  const composer = useComposer(state, roster, submit, () => {
    pinnedRef.current = true;
  });

  return (
    <main className={fullPage ? `${styles.panel} ${styles.page}` : styles.panel}>
      {composer.attachment.dragging && (
        <div className={styles.dropZone} role="status">
          <div>
            <span aria-hidden="true">🌱</span>
            <strong>파일을 여기에 놓아주세요</strong>
            <small>이미지, PDF, TXT, MD, CSV 한 개 (최대 5MB)</small>
          </div>
        </div>
      )}
      <RoomHeader fullPage={fullPage} />
      <Participants
        picks={picks}
        choices={choices}
        roster={roster}
        mention={composer.mention}
        fullPage={fullPage}
        discussing={Boolean(state.discussion)}
        selected={composer.plan.draft.selected}
        openTab={online ? openTab : undefined}
      />
      <MessageLog rows={state.rows} choices={choices} busy={state.busy} pinnedRef={pinnedRef}>
        <Welcome fullPage={fullPage} online={online} roster={roster} choose={composer.compose} />
      </MessageLog>
      {online && state.delayedTabs && state.delayedTabs.length > 0 && (
        <aside className={styles.tabHint} role="status">
          <span>답변 확인이 늦어지고 있어요. 해당 탭을 잠시 열어 보세요.</span>
          {state.delayedTabs.map((member) => (
            <button key={member} type="button" onClick={() => openTab(member)}>
              {roster.names[member]} 탭 열기
            </button>
          ))}
        </aside>
      )}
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
