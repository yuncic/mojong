import { messageLimit, followLimit } from '@/shared/textLimits';
import { isImage, type Attachment } from '@/shared/attachment';
import type { Room, RoomCommand } from '@/shared/protocol';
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
  const command: RoomCommand | undefined = allowed
    ? { type: 'join', id: discussion.id, message: message.trim() }
    : undefined;
  return { mode: 'join', hint: hint(), command } as const;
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
  const groupRequest = !singleTarget || /^너[네희]끼리/.test(prompt);
  if (!image && !invalid && groupRequest && wantsDebate(prompt)) {
    const speakers = selected.length > 1 ? selected : connected;
    const canStart =
      message.length <= messageLimit &&
      route &&
      !room.busy &&
      speakers.length >= 2 &&
      speakers.every((member) => ready.includes(member));
    const command: RoomCommand | undefined = canStart
      ? { type: 'debate', topic: prompt, speakers }
      : undefined;
    const labels = speakers.map((member) => room.peers[member]?.model ?? names[member]);
    return { mode: 'debate', draft, labels, command } as const;
  }

  // 번갈아 답하기는 기존 A/B 두 탭 사이에서만 지원한다.
  const canAlternate = singleTarget && (selected[0] === 'A' || selected[0] === 'B');
  const alternating = canAlternate && options.follow;
  const pairReady = !room.busy && ready.includes('A') && ready.includes('B');
  const invalidTarget = invalid || selected.some((member) => !connected.includes(member));
  const broadcast =
    Boolean(image || message.trim()) && !invalid && selected.length === 0 && connected.length > 0;
  let command: RoomCommand | undefined;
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
    draft,
    command,
    invalidTarget,
    broadcast,
    canAlternate,
    alternating,
  } as const;
}
export type Submission = ReturnType<typeof planSubmission>;
