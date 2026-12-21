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

  const plan = planSubmission(state, roster, message, options);

  function compose(text: string) {
    setMessage(text);
    input.current?.focus();
  }

  function mention(targets: Member[]) {
    const prefix = targets.map((member) => `@${roster.names[member]}`).join(' ');
    compose(`${prefix} ${plan.draft.prompt}`);
  }

  function submit() {
    if (!plan.command || !send(plan.command)) return;
    onSent();
    setMessage('');
    if (plan.mode !== 'join') setOptions({ ...options, share: undefined, follow: false });
  }

  return { message, setMessage, input, options, setOptions, plan, compose, mention, submit };
}
export type Composer = ReturnType<typeof useComposer>;
