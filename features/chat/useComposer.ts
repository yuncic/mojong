import { useImageAttachment } from './useImageAttachment';
import { useRef, useState } from 'react';
import type { Member, Room, RoomCommand } from '@/shared/protocol';
import type { Roster } from './roster';
import { planSubmission, type ReplyOptions } from './submission';

export function useComposer(
  state: Room,
  roster: Roster,
  send: (command: RoomCommand) => boolean,
  onSent: () => void,
) {
  const [message, setMessage] = useState('');
  const [options, setOptions] = useState<ReplyOptions>({
    follow: false,
    rounds: 1,
    instruction: '',
  });
  const input = useRef<HTMLTextAreaElement>(null);

  const attachment = useImageAttachment();
  const plan = planSubmission(state, roster, message, options, attachment.image);
  const canSubmit = Boolean(
    plan.command &&
    !attachment.error &&
    !attachment.loading &&
    (!attachment.image || plan.mode === 'ask'),
  );

  function compose(text: string) {
    setMessage(text);
    input.current?.focus();
  }

  function mention(targets: Member[]) {
    const prefix = targets.map((member) => `@${roster.names[member]}`).join(' ');
    compose(`${prefix} ${plan.draft.prompt}`);
  }

  function submit() {
    if (!canSubmit || !plan.command) return;
    if (attachment.image && plan.mode === 'ask' && plan.broadcast) {
      const names = roster.connected.map((member) => roster.names[member]).join(', ');
      if (!window.confirm(`연결된 AI 전체(${names})에 이미지와 질문을 보낼까요?`)) return;
    }
    if (!send(plan.command)) return;
    attachment.clear();
    onSent();
    setMessage('');
    if (plan.mode !== 'join') setOptions({ ...options, share: undefined, follow: false });
  }

  return {
    attachment,
    canSubmit,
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
