import { useAttachment } from './useAttachment';
import { useRef, useState } from 'react';
import type { Member, Room, SubmissionCommand } from '@/shared/protocol';
import type { Roster } from './roster';
import { planSubmission, type ReplyOptions } from './submission';

export function useComposer(
  state: Room,
  roster: Roster,
  requestSubmission: (command: SubmissionCommand) => Promise<boolean>,
  onSent: () => void,
) {
  const [draft, setDraft] = useState({ text: '' });
  const [comment, setComment] = useState<{ id: string; text: string }>();
  const [submitting, setSubmitting] = useState(false);
  const { discussion } = state;
  const message = discussion ? (comment?.id === discussion.id ? comment.text : '') : draft.text;
  function setMessage(text: string) {
    if (discussion) setComment({ id: discussion.id, text });
    else setDraft({ text });
  }
  const [options, setOptions] = useState<ReplyOptions>({
    follow: false,
    rounds: 1,
    instruction: '',
  });
  const input = useRef<HTMLTextAreaElement>(null);

  const attachment = useAttachment(Boolean(discussion));
  const plan = planSubmission(state, roster, message, options, attachment.image);
  const canSubmit = Boolean(
    !submitting &&
    plan.command &&
    (plan.mode === 'join' ||
      (!attachment.error && !attachment.loading && (!attachment.image || plan.mode === 'ask'))),
  );

  function compose(text: string) {
    setMessage(text);
    input.current?.focus();
  }

  function mention(targets: Member[]) {
    const prefix = targets.map((member) => `@${roster.names[member]}`).join(' ');
    compose(`${prefix} ${plan.draft.prompt}`);
  }

  const topicCommand = plan.mode === 'ask' ? plan.debate.command : undefined;

  async function submit(intent: 'default' | 'topic' = 'default') {
    const command = intent === 'topic' ? topicCommand : plan.command;
    if (!canSubmit || !command) return;
    if (attachment.image && command.type === 'ask' && plan.mode === 'ask' && plan.broadcast) {
      const names = roster.connected.map((member) => roster.names[member]).join(', ');
      if (!window.confirm(`연결된 AI 전체(${names})에 파일과 질문을 보낼까요?`)) return;
    }
    setSubmitting(true);
    const accepted = await requestSubmission(command);
    setSubmitting(false);
    if (!accepted) return;

    // 내용이 같아도 접수 전에 다시 작성한 초안은 다른 입력이다.
    if (command.type === 'join') {
      setComment((current) => (current === comment ? undefined : current));
    } else {
      setDraft((current) => (current === draft ? { text: '' } : current));
      attachment.clearSubmitted();
      setOptions((current) =>
        current === options ? { ...options, share: undefined, follow: false } : current,
      );
    }
    onSent();
  }

  return {
    attachment,
    unsentComment: discussion ? undefined : comment?.text,
    hasSavedDraft: Boolean(discussion && (draft.text || attachment.image || attachment.loading)),
    canSubmit,
    canStartTopic: canSubmit && Boolean(topicCommand),
    message,
    setMessage,
    input,
    options,
    setOptions,
    plan,
    compose,
    mention,
    submit,
  };
}
export type Composer = ReturnType<typeof useComposer>;
