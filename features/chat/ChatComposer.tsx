import { MdAttachFile } from 'react-icons/md';
import { messageLimit, followLimit } from '@/shared/textLimits';
import type { Composer } from './useComposer';
import type { Member, Room, RoomCommand } from '@/shared/protocol';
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
  send: (command: RoomCommand) => void;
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

function MessageOptions({
  room,
  roster,
  plan,
  options,
  setOptions,
}: Pick<ComposerProps, 'room' | 'roster'> & Pick<Composer, 'plan' | 'options' | 'setOptions'>) {
  if (plan.mode === 'join') return <small>{plan.hint}</small>;
  if (plan.mode === 'debate')
    return (
      <small>
        {plan.labels.join(', ')}에게 이 토론의 발언을 공유해요. 각 2회 발언
        {plan.labels.length < 2 ? ' (2명 이상 필요)' : ''}
      </small>
    );

  const { names, connected } = roster;
  const { latest } = room;
  return (
    <>
      {plan.invalidTarget && <small>연결된 AI 이름을 확인해 주세요.</small>}
      {plan.broadcast && (
        <small>
          전체 {connected.length}명에게 보내기{room.active.length ? ' (응답 완료 후 가능)' : ''}
        </small>
      )}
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
        <AttachmentPreview attachment={composer.attachment} />
        {composer.attachment.image && (
          <small>
            {discussion
              ? '토론 중에는 파일을 보낼 수 없어요. 파일을 제거하거나 토론을 마쳐 주세요.'
              : !plan.draft.prompt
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
              disabled={composer.attachment.loading || Boolean(composer.attachment.image)}
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                if (files.length) composer.attachment.attach(files);
                event.currentTarget.value = '';
              }}
            />
          </label>
          <MentionInput
            input={input}
            live={Boolean(discussion)}
            names={roster.names}
            ready={roster.ready}
            message={message}
            setMessage={setMessage}
          />
          <button type="submit" disabled={!online || !composer.canSubmit}>
            {plan.mode === 'debate' ? '토론 시작' : '보내기'}
          </button>
        </div>
        <LengthHint value={message} limit={messageLimit} />
      </form>
    </>
  );
}
