import { resolveChoices } from './garden/characters';
import { openRoom } from './openRoom';
import { useState } from 'react';
import type { Roster } from './roster';
import { Plant } from './garden/Plant';
import { CharacterButton, CharacterPicker, useCharacters } from './garden/CharacterPicker';
import { Garden, EmptySlot, PlantedSlot } from './garden/Garden';
import { type Member } from '@/shared/protocol';
import styles from './ChatRoom.module.css';

type Layout = { fullPage: boolean };
const supportsTabs = import.meta.env.MODE === 'guest';
export function RoomHeader({ fullPage }: Layout) {
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  async function expand() {
    setOpening(true);
    setFailed(false);
    try {
      await openRoom();
    } catch {
      setFailed(true);
    } finally {
      setOpening(false);
    }
  }
  return (
    <header>
      <img src="/icons/128.png" alt="빼꼼이" />
      <strong>mojong</strong>
      <small>{supportsTabs ? '새 채팅만 연결할 수 있어요' : '그룹 채팅'}</small>
      {!fullPage && (
        <button
          type="button"
          onClick={() => void expand()}
          disabled={opening}
          className={styles.expand}
          aria-label="전체 화면 창 열기"
          title="전체 화면 창 열기"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6m0 6 7-7" />
          </svg>
        </button>
      )}
      {failed && <span role="alert">창을 열지 못했어요. 다시 시도해 주세요.</span>}
    </header>
  );
}

type ParticipantsProps = Layout & {
  roster: Roster;
  mention: (targets: Member[]) => void;
  selected: Member[];
  discussing: boolean;
  openTab?: (member: Member) => void;
};

export function Participants({
  roster,
  mention,
  fullPage,
  selected,
  discussing,
  openTab,
}: ParticipantsProps) {
  const picks = useCharacters();
  const choices = resolveChoices(picks);
  const [picker, setPicker] = useState<Member>();
  const { names, ready, connected, participants } = roster;
  return (
    <>
      {fullPage && (
        <section aria-label="참여자">
          <h3>
            참여 AI <span>{connected.length}명 연결</span>
          </h3>
          {participants.map(({ member, name, label, available, connected, status }) => (
            <div key={member} className={styles.member} data-connected={connected}>
              <button
                disabled={discussing || !available}
                onClick={() => mention([member])}
                aria-pressed={selected.includes(member)}
              >
                <b>@{name}</b>
                <small>{status}</small>
              </button>
              <CharacterButton
                label={label}
                value={choices[member]}
                onClick={() => setPicker(member)}
              />
            </div>
          ))}
          <button disabled={discussing || ready.length < 2} onClick={() => mention(ready)}>
            <b>연결된 AI</b>
            <small>{ready.map((member) => names[member]).join(', ') || '연결 대기'}</small>
          </button>
        </section>
      )}
      <Garden compact={!fullPage}>
        {!supportsTabs && connected.length === 0 && <p>테스트 탭을 연결해 주세요.</p>}
        {participants.map(({ member, label, connected, speaking, opening, hasTab }) => {
          const visit = () => openTab?.(member);
          if (!connected) {
            if (!supportsTabs) return null;
            return (
              <EmptySlot
                key={member}
                name={label}
                existing={hasTab}
                pending={opening}
                disabled={!openTab}
                onInvite={visit}
              />
            );
          }
          const character = choices[member];
          return (
            <PlantedSlot
              key={member}
              name={label}
              character={character}
              speaking={speaking}
              onChoose={() => setPicker(member)}
              onVisit={supportsTabs ? visit : undefined}
              disabled={!openTab}
            >
              <Plant key={character} name={character} talking={speaking} />
            </PlantedSlot>
          );
        })}
      </Garden>
      {picker && (
        <CharacterPicker
          member={picker}
          names={names}
          choices={picks}
          onClose={() => setPicker(undefined)}
        />
      )}
    </>
  );
}

export function Welcome({
  roster,
  fullPage,
  online,
  choose,
}: Layout & { roster: Roster; online: boolean; choose: (text: string) => void }) {
  const { ready, participants } = roster;
  if (!fullPage)
    return (
      <aside>
        <h2>누구에게 먼저 물어볼까?</h2>
        그냥 보내면 연결된 AI 모두가 답해. 한 명만 부르려면 @를 입력해 봐.
        {supportsTabs && online && participants.some((person) => !person.hasPeer) && (
          <p>화단의 + 버튼으로 AI를 초대해 봐.</p>
        )}
      </aside>
    );
  return (
    <aside>
      <h2>무슨 이야기를 나눠볼까?</h2>
      <p>
        {ready.length < 2
          ? '화단에서 + 버튼을 눌러 AI 탭을 열어 봐. 두 명부터 토론할 수 있어.'
          : '참여 AI 이름을 눌러 질문하거나, 함께 토론해 봐.'}
      </p>
      <div className={styles.examples}>
        <button
          disabled={!ready.length}
          onClick={() => choose('2050년에는 어떤 직업이 새로 생길까?')}
        >
          <b>각자 의견 듣기</b>
          <small>2050년에는 어떤 직업이 새로 생길까?</small>
        </button>
        <button
          disabled={ready.length < 2}
          onClick={() => choose('2050년 AI가 바꿀 일상에 대해 토론해 봐.')}
        >
          <b>함께 토론하기</b>
          <small>2050년 AI가 바꿀 일상에 대해 토론해 봐.</small>
        </button>
      </div>
    </aside>
  );
}
