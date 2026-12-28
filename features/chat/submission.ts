import { messageLimit, followLimit } from '@/shared/textLimits';
import { isImage, type Attachment } from '@/shared/attachment';
import type { Room, SubmissionCommand } from '@/shared/protocol';
import { nextPendingLength, wantsDebate } from './debate';
import { readDraft, routeDraft } from './mentions';
import type { Roster } from './roster';

export type ReplyOptions = {
  follow: boolean;
  rounds: number;
  instruction: string;
  share?: string;
};

function joinDiscussion(room: Room, discussion: NonNullable<Room['discussion']>, message: string) {
  const pending = nextPendingLength(discussion.pending, message.trim());
  function hint() {
    if (discussion.closing) return '마지막 발언 중이에요.';
    if (discussion.paused && room.active.length > 0) return '현재 발언이 끝나면 멈춰요.';
    if (pending === undefined) return '다음 발언을 기다리거나 메시지를 줄여 주세요.';
    if (discussion.pending > 0) return '다음 발언부터 내 말을 반영해요.';
    return `${discussion.participants}와 대화에 참여하세요.`;
  }
  const allowed =
    !discussion.closing &&
    message.trim().length > 0 &&
    message.length <= messageLimit &&
    pending !== undefined;
  const command: SubmissionCommand | undefined = allowed
    ? { type: 'join', id: discussion.id, message: message.trim() }
    : undefined;
  return { mode: 'join', hint: hint(), command } as const;
}

function planDebate(
  room: Room,
  roster: Roster,
  draft: ReturnType<typeof readDraft>,
  length: number,
  hasAttachment: boolean,
  sharesReply: boolean,
) {
  const speakers = draft.selected.length ? draft.selected : roster.connected;
  const names = speakers.map((member) => roster.names[member]).join(', ');
  function unavailableReason() {
    if (hasAttachment) return '파일을 빼면 입력한 주제로 토론할 수 있어요.';
    if (sharesReply) return '마지막 답변 공유를 해제하면 새 주제로 토론할 수 있어요.';
    if (draft.invalid) return '멘션한 AI 이름을 확인해 주세요.';
    if (speakers.length < 2) return '토론하려면 AI가 두 명 이상 필요해요.';
    if (room.busy || !speakers.every((member) => roster.ready.includes(member)))
      return '참여할 AI가 모두 준비되면 토론할 수 있어요.';
    if (length > messageLimit) return '토론 주제를 입력 한도에 맞게 줄여 주세요.';
    if (!draft.prompt) return '토론할 주제를 입력해 주세요.';
  }
  const reason = unavailableReason();
  const command: SubmissionCommand | undefined = reason
    ? undefined
    : { type: 'debate', topic: draft.prompt, speakers };
  return { command, hint: reason ?? `${names}에게 주제와 토론 발언을 공유해요. 각 2회 발언` };
}

export function planSubmission(
  room: Room,
  roster: Roster,
  message: string,
  options: ReplyOptions,
  image?: Attachment,
) {
  const { connected, ready, names } = roster;
  const draft = readDraft(message, names);
  if (room.discussion) return { draft, ...joinDiscussion(room, room.discussion, message) };

  const route = routeDraft(
    image && !draft.prompt
      ? {
          ...draft,
          prompt: isImage(image) ? '이 이미지를 설명해 줘.' : '이 파일의 내용을 설명해 줘.',
        }
      : draft,
    connected,
  );
  const { prompt, selected, invalid } = draft;
  const singleTarget = selected.length === 1;
  const keyword = !image && !invalid && !singleTarget && wantsDebate(prompt);
  const sharesReply = Boolean(options.share && options.share === room.latest?.id);
  const debate = planDebate(
    room,
    roster,
    draft,
    message.length,
    Boolean(image),
    !keyword && sharesReply,
  );
  if (keyword) return { mode: 'debate', draft, ...debate } as const;

  // 번갈아 답하기는 기존 A/B 두 탭 사이에서만 지원한다.
  const canAlternate = singleTarget && (selected[0] === 'A' || selected[0] === 'B');
  const alternating = canAlternate && options.follow;
  const pairReady = !room.busy && ready.includes('A') && ready.includes('B');
  const invalidTarget = invalid || selected.some((member) => !connected.includes(member));
  const broadcast =
    Boolean(image || message.trim()) && !invalid && selected.length === 0 && connected.length > 0;
  let command: SubmissionCommand | undefined;
  if (
    message.length <= messageLimit &&
    (!alternating || options.instruction.length <= followLimit) &&
    !room.progress &&
    route &&
    route.targets.every((member) => ready.includes(member)) &&
    (!alternating || pairReady)
  ) {
    command = {
      type: 'ask',
      message: route.message,
      image,
      share: options.share === room.latest?.id ? options.share : undefined,
      follow: alternating ? options.instruction : '',
      rounds: alternating ? options.rounds : 0,
    };
  }
  return {
    mode: 'ask',
    debate,
    draft,
    command,
    invalidTarget,
    broadcast,
    canAlternate,
    alternating,
  } as const;
}
export type Submission = ReturnType<typeof planSubmission>;
