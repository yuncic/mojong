import { MdAttachFile, MdClose, MdOutlineForum } from 'react-icons/md';
import { messageLimit, followLimit } from '@/shared/textLimits';
import type { Composer } from './useComposer';
import type { ControlCommand, Member, Room } from '@/shared/protocol';
import type { Roster } from './roster';

import { AttachmentPreview } from './AttachmentPreview';
import { attachmentAccept, isImage } from '@/shared/attachment';
import { MentionInput } from './MentionInput';
import styles from './ChatRoom.module.css';

type ComposerProps = {
  room: Room;
  online: boolean;
  roster: Roster;
  composer: Composer;
  send: (command: ControlCommand) => void;
  showShortcuts: boolean;
};

function MentionShortcuts({
  roster,
  selected,
  mention,
}: {
  roster: Roster;
  selected: Member[];
  mention: (targets: Member[]) => void;
}) {
  return (
    <section className={styles.mentions} aria-label="멘션 대상">
      {roster.participants
        .filter((person) => person.hasPeer)
        .map(({ member, name, status, available }) => (
          <button
            key={member}
            type="button"
            title={status}
            disabled={!available}
            aria-pressed={selected.includes(member)}
            onClick={() => mention([member])}
          >
            @{name}
            <small>{status}</small>
          </button>
        ))}
      {roster.ready.length >= 2 && (
        <button type="button" onClick={() => mention(roster.ready)}>
          모두
        </button>
      )}
    </section>
  );
}

function LengthHint({ value, limit }: { value: string; limit: number }) {
  if (!value) return null;
  const excess = value.length - limit;
  return (
    <small className={styles.lengthHint} role={excess > 0 ? 'alert' : undefined}>
      {value.length.toLocaleString('ko-KR')} / {limit.toLocaleString('ko-KR')}자
      {excess > 0 && ` 초과분 ${excess.toLocaleString('ko-KR')}자를 줄여 주세요.`}
    </small>
  );
}

function DebateSuggestion({
  suggestion,
  roster,
  send,
}: Pick<ComposerProps, 'roster' | 'send'> & { suggestion: NonNullable<Room['suggestion']> }) {
  const { id, speakers, sharing, hasAttachment } = suggestion;
  const names = speakers.map((member) => roster.names[member]).join(', ');
  return (
    <div className={styles.suggestion} role="group" aria-label="토론 제안">
      <span aria-live="polite">
        <strong>AI끼리 서로의 답변을 검토해 볼까요?</strong>
        <small>
          {names}가 이번 질문과 답변을 공유하고 두 번씩 발언해요.
          {hasAttachment && ' 파일은 다시 보내지 않아요.'}
        </small>
        {sharing === 'excerpt' && <small>전송 한도를 넘어 긴 답변은 고르게 발췌해요.</small>}
        {sharing === 'conditional' && (
          <small>발언이 추가돼 한도를 넘을 때만 긴 답변을 고르게 발췌해요.</small>
        )}
      </span>
      <button type="button" onClick={() => send({ type: 'discussAnswers', id })}>
        이 답변으로 토론하기
      </button>
      <button
        type="button"
        className={styles.dismiss}
        aria-label="토론 제안 닫기"
        onClick={() => send({ type: 'dismissSuggestion', id })}
      >
        <MdClose size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

function MessageOptions({
  room,
  roster,
  plan,
  options,
  setOptions,
}: Pick<ComposerProps, 'room' | 'roster'> & Pick<Composer, 'plan' | 'options' | 'setOptions'>) {
  if (plan.mode !== 'ask') return <small>{plan.hint}</small>;

  const { names, connected } = roster;
  const { latest } = room;
  return (
    <>
      {plan.invalidTarget && <small>연결된 AI 이름을 확인해 주세요.</small>}
      {plan.broadcast && (
        <small>
          전체 {connected.length}명에게 보내기{room.active.length ? ' (응답 완료 후 가능)' : ''}
          {plan.debate.command && ' / 토론 시 각 2회 발언'}
        </small>
      )}
      {!plan.broadcast && plan.debate.command && <small>토론 시 {plan.debate.hint}</small>}
      {plan.canAlternate && (
        <label>
          <input
            type="checkbox"
            checked={options.follow}
            onChange={(event) => setOptions({ ...options, follow: event.target.checked })}
          />{' '}
          @{names.A}와 @{names.B} 번갈아 답하기
        </label>
      )}
      {plan.alternating && (
        <div>
          <select
            aria-label="추가 답변 횟수"
            value={options.rounds}
            onChange={(event) => setOptions({ ...options, rounds: Number(event.target.value) })}
          >
            {[1, 2, 3, 4, 5, 6].map((count) => (
              <option key={count} value={count}>
                추가 {count}회
              </option>
            ))}
          </select>
          <textarea
            rows={1}
            aria-label="후속 질문"
            placeholder="직전 답변에 의견 더하기"
            value={options.instruction}
            onChange={(event) => setOptions({ ...options, instruction: event.target.value })}
          />
        </div>
      )}
      {plan.alternating && <LengthHint value={options.instruction} limit={followLimit} />}
      {latest && (
        <label>
          <input
            type="checkbox"
            checked={options.share === latest.id}
            onChange={(event) =>
              setOptions({ ...options, share: event.target.checked ? latest.id : undefined })
            }
          />{' '}
          @{names[latest.member]}의 마지막 완료 답변 함께 보내기
        </label>
      )}
    </>
  );
}

export function ChatComposer({
  room,
  online,
  roster,
  composer,
  send,
  showShortcuts,
}: ComposerProps) {
  const { plan, input, message, setMessage, options, setOptions, submit, mention } = composer;
  const { discussion } = room;
  return (
    <>
      {showShortcuts && !discussion && (
        <MentionShortcuts roster={roster} selected={plan.draft.selected} mention={mention} />
      )}
      <form
        onPaste={composer.attachment.paste}
        onSubmit={(event) => {
          event.preventDefault();
          if (online) submit();
        }}
      >
        {online && !room.busy && room.suggestion && (
          <DebateSuggestion suggestion={room.suggestion} roster={roster} send={send} />
        )}
        {composer.hasSavedDraft && <small>작성 중이던 질문은 토론이 끝나면 돌아와요.</small>}
        {composer.unsentComment && (
          <details className={styles.unsent}>
            <summary>보내지 못한 토론 발언 보기</summary>
            <p>{composer.unsentComment}</p>
          </details>
        )}
        <MessageOptions
          room={room}
          roster={roster}
          plan={plan}
          options={options}
          setOptions={setOptions}
        />
        {discussion && !discussion.closing && (
          <button
            type="button"
            disabled={!online}
            onClick={() =>
              send({ type: discussion.paused ? 'resume' : 'pause', id: discussion.id })
            }
          >
            {discussion.paused ? '재개' : '일시정지'}
          </button>
        )}
        {room.busy && (
          <button type="button" onClick={() => send({ type: 'stop' })}>
            전체 중단
          </button>
        )}
        {!discussion && <AttachmentPreview attachment={composer.attachment} />}
        {!discussion && composer.attachment.image && (
          <small>
            {!plan.draft.prompt
              ? isImage(composer.attachment.image)
                ? '질문이 없으면 “이 이미지를 설명해 줘.”로 보내요.'
                : '질문이 없으면 “이 파일의 내용을 설명해 줘.”로 보내요.'
              : '이번 질문에만 파일을 첨부해요.'}
          </small>
        )}
        <div className={styles.composer}>
          <label className={styles.filePicker}>
            <MdAttachFile size={24} aria-hidden="true" />
            <input
              type="file"
              title="파일 첨부"
              aria-label="파일 첨부"
              accept={attachmentAccept}
              disabled={
                Boolean(discussion) ||
                composer.attachment.loading ||
                Boolean(composer.attachment.image)
              }
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                if (files.length) composer.attachment.attach(files);
                event.currentTarget.value = '';
              }}
            />
          </label>
          <MentionInput
            key={discussion?.id ?? 'question'}
            input={input}
            live={Boolean(discussion)}
            names={roster.names}
            ready={roster.ready}
            message={message}
            setMessage={setMessage}
          />
          {plan.mode === 'ask' && (
            <button
              type="button"
              className={styles.topicButton}
              title={plan.debate.hint}
              aria-description={plan.debate.hint}
              disabled={!online || !composer.canStartTopic}
              onClick={() => submit('topic')}
            >
              <MdOutlineForum size={18} aria-hidden="true" />
              토론시키기
            </button>
          )}
          <button type="submit" disabled={!online || !composer.canSubmit}>
            {plan.mode === 'debate' ? '토론시키기' : '보내기'}
          </button>
        </div>
        <LengthHint value={message} limit={messageLimit} />
      </form>
    </>
  );
}
