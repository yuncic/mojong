// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { ChatComposer } from '@/features/chat/ChatComposer';
import { createRoster } from '@/features/chat/roster';
import { useComposer } from '@/features/chat/useComposer';
import type { Room, RoomCommand } from '@/shared/protocol';

afterEach(cleanup);

const room: Room = {
  peers: {
    A: { model: 'ChatGPT', ready: true },
    B: { model: 'Gemini', ready: true },
  },
  active: [],
  rows: [],
  busy: false,
  notice: '',
};
const suggestion: NonNullable<Room['suggestion']> = {
  id: crypto.randomUUID(),
  speakers: ['A', 'B'],
  sharing: 'excerpt',
  hasAttachment: true,
};

function Editor({
  state,
  send,
  online = true,
}: {
  state: Room;
  send: (command: RoomCommand) => boolean;
  online?: boolean;
}) {
  const roster = createRoster(state);
  const composer = useComposer(state, roster, send, () => undefined);
  return (
    <ChatComposer
      room={state}
      online={online}
      roster={roster}
      composer={composer}
      send={send}
      showShortcuts={false}
    />
  );
}

test('연결된 화면에서 발췌 안내를 미리 보여주고 닫으면 초안을 전송하지 않는다', () => {
  const send = vi.fn(() => true);
  const state = { ...room, suggestion };
  const { rerender } = render(<Editor state={state} send={send} online={false} />);
  expect(screen.queryByRole('button', { name: 'AI끼리 토론하기' })).toBeNull();
  rerender(<Editor state={{ ...state, busy: true }} send={send} />);
  expect(screen.queryByRole('button', { name: 'AI끼리 토론하기' })).toBeNull();
  rerender(<Editor state={state} send={send} />);
  const proposal = screen.getByRole('group', { name: '토론 제안' });
  expect(proposal.textContent).toContain('ChatGPT, Gemini');
  expect(proposal.textContent).toContain('발췌');
  expect(proposal.textContent).toContain('파일은 다시 보내지 않아요');
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '다음 질문' } });
  expect(send).not.toHaveBeenCalled();
  const dismiss = screen.getByRole('button', { name: '토론 제안 닫기' });
  expect(dismiss).toHaveProperty('type', 'button');
  fireEvent.click(dismiss);
  expect(send.mock.calls).toEqual([[{ type: 'dismissSuggestion', id: suggestion.id }]]);
  expect(screen.getByDisplayValue('다음 질문')).toBeTruthy();
});

test('제안으로 시작한 토론에 끼어들어도 기존 초안과 파일은 다음 질문에만 보낸다', async () => {
  const send = vi.fn(() => true);
  const { rerender } = render(<Editor state={{ ...room, suggestion }} send={send} />);
  const draft = '@ChatGPT 파일을 읽어 줘';
  fireEvent.change(screen.getByRole('combobox'), { target: { value: draft } });
  const file = new File(['abc'], '견적.txt', { type: 'text/plain' });
  fireEvent.change(screen.getByLabelText('파일 첨부'), { target: { files: [file] } });
  await screen.findByText(file.name);
  const start = screen.getByRole('button', { name: 'AI끼리 토론하기' });
  expect(start).toHaveProperty('type', 'button');
  fireEvent.click(start);
  expect(send.mock.calls).toEqual([[{ type: 'discussAnswers', id: suggestion.id }]]);

  const id = crypto.randomUUID();
  const discussion = {
    id,
    pending: 0,
    closing: false,
    paused: false,
    participants: 'ChatGPT, Gemini',
  };
  rerender(<Editor state={{ ...room, busy: true, discussion }} send={send} />);
  expect(screen.getByRole('combobox')).toHaveProperty('value', '');
  expect(screen.queryByText(file.name)).toBeNull();
  expect(screen.getByLabelText('파일 첨부')).toHaveProperty('disabled', true);
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '배송비도 비교해 줘' } });
  fireEvent.click(screen.getByRole('button', { name: '보내기' }));
  expect(send).toHaveBeenNthCalledWith(2, { type: 'join', id, message: '배송비도 비교해 줘' });

  const comment = screen.getByRole('combobox');
  comment.focus();
  fireEvent.change(comment, { target: { value: '종료 직전 작성한 발언' } });
  rerender(<Editor state={room} send={send} />);
  expect(screen.getByText('종료 직전 작성한 발언')).toBeTruthy();
  expect(document.activeElement).not.toBe(screen.getByRole('combobox'));
  fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
  expect(send).toHaveBeenCalledTimes(2);
  expect(screen.getByDisplayValue(draft)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '보내기' }));
  expect(send).toHaveBeenNthCalledWith(
    3,
    expect.objectContaining({
      type: 'ask',
      message: '@A 파일을 읽어 줘',
      image: { name: file.name, type: file.type, base64: 'YWJj' },
    }),
  );
});
