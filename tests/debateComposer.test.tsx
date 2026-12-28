// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  send: (command: RoomCommand) => boolean | Promise<boolean>;
  online?: boolean;
}) {
  const roster = createRoster(state);
  const composer = useComposer(
    state,
    roster,
    async (command) => send(command),
    () => undefined,
  );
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
  expect(screen.queryByRole('button', { name: '이 답변으로 토론하기' })).toBeNull();
  rerender(<Editor state={{ ...state, busy: true }} send={send} />);
  expect(screen.queryByRole('button', { name: '이 답변으로 토론하기' })).toBeNull();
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
  const start = screen.getByRole('button', { name: '이 답변으로 토론하기' });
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
  await waitFor(() => expect(screen.getByRole('combobox')).toHaveProperty('value', ''));

  const comment = screen.getByRole('combobox');
  comment.focus();
  fireEvent.change(comment, { target: { value: '종료 직전 작성한 발언' } });
  rerender(<Editor state={room} send={send} />);
  expect(screen.getByText('종료 직전 작성한 발언')).toBeTruthy();
  expect(document.activeElement).not.toBe(screen.getByRole('combobox'));
  fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
  expect(send).toHaveBeenCalledTimes(2);
  expect(screen.getByDisplayValue(draft)).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '보내기' })));
  expect(send).toHaveBeenNthCalledWith(
    3,
    expect.objectContaining({
      type: 'ask',
      message: '@A 파일을 읽어 줘',
      image: { name: file.name, type: file.type, base64: 'YWJj' },
    }),
  );
});

test('첫 질문도 연결된 AI에게 바로 토론시키며 일반 보내기는 그대로 질문한다', async () => {
  const send = vi.fn(() => true);
  render(<Editor state={room} send={send} />);
  const input = screen.getByRole('combobox');
  const debate = screen.getByRole('button', { name: '토론시키기' });
  expect(debate).toHaveProperty('type', 'button');
  expect(debate).toHaveProperty('disabled', true);
  fireEvent.change(input, { target: { value: '  공동 구매의 장단점  ' } });
  expect(send).not.toHaveBeenCalled();
  fireEvent.click(debate);
  fireEvent.click(debate);
  expect(send.mock.calls).toEqual([
    [{ type: 'debate', speakers: ['A', 'B'], topic: '공동 구매의 장단점' }],
  ]);
  await waitFor(() => expect(input).toHaveProperty('value', ''));
  fireEvent.change(input, { target: { value: '공동 구매의 장단점' } });
  await act(async () => fireEvent.keyDown(input, { key: 'Enter' }));
  expect(send).toHaveBeenNthCalledWith(2, expect.objectContaining({ type: 'ask' }));
});

test('토론시키기는 명시한 두 AI에만 새 주제를 보내고 전송 실패 시에는 초안을 남긴다', async () => {
  const send = vi.fn(() => false);
  const state = {
    ...room,
    peers: { ...room.peers, C: { model: 'Claude', ready: true } },
    suggestion,
  };
  render(<Editor state={state} send={send} />);
  const draft = '@Claude @Gemini 배송비를 줄이는 방법';
  const input = screen.getByRole('combobox');
  fireEvent.change(input, { target: { value: draft } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '토론시키기' })));
  expect(send.mock.calls).toEqual([
    [{ type: 'debate', speakers: ['C', 'B'], topic: '배송비를 줄이는 방법' }],
  ]);
  expect(input).toHaveProperty('value', draft);
});

test('한 명 또는 잘못된 멘션, 응답 중, 연결 끊김, 파일과 답변 공유는 직접 토론을 막는다', async () => {
  const send = vi.fn(() => true);
  const state = { ...room, latest: { member: 'A' as const, id: crypto.randomUUID() } };
  const { rerender } = render(<Editor state={state} send={send} />);
  const input = screen.getByRole('combobox');
  const start = () => screen.getByRole('button', { name: '토론시키기' });
  for (const value of [
    ' ',
    '@Gemini 주제',
    '@ChatGPT 너네끼리 토론해 봐',
    '@없는이름 주제',
    '@ChatGPT @Claude 주제',
    '가'.repeat(30001),
  ]) {
    fireEvent.change(input, { target: { value } });
    expect(start()).toHaveProperty('disabled', true);
  }
  fireEvent.change(input, { target: { value: '새 주제' } });
  rerender(
    <Editor state={{ ...state, peers: { A: { model: 'ChatGPT', ready: true } } }} send={send} />,
  );
  expect(start()).toHaveProperty('disabled', true);
  rerender(<Editor state={{ ...state, busy: true }} send={send} />);
  expect(start()).toHaveProperty('disabled', true);
  rerender(<Editor state={state} send={send} online={false} />);
  expect(start()).toHaveProperty('disabled', true);
  rerender(<Editor state={state} send={send} />);
  const share = screen.getByRole('checkbox', { name: /마지막 완료 답변/ });
  fireEvent.click(share);
  expect(start()).toHaveProperty('disabled', true);
  fireEvent.click(share);
  expect(start()).toHaveProperty('disabled', false);
  const file = new File(['abc'], '개인.txt', { type: 'text/plain' });
  fireEvent.change(screen.getByLabelText('파일 첨부'), { target: { files: [file] } });
  expect(start()).toHaveProperty('disabled', true);
  await screen.findByText(file.name);
  expect(start()).toHaveProperty('disabled', true);
  expect(send).not.toHaveBeenCalled();
});
