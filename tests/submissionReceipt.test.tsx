// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { ChatComposer } from '@/features/chat/ChatComposer';
import { createSession } from '@/features/chat/background/session';
import { createRoster } from '@/features/chat/roster';
import { useComposer } from '@/features/chat/useComposer';
import { useRoom } from '@/features/chat/useRoom';
import { panelMessage } from '@/shared/protocol';

const runtime = vi.hoisted(() => ({ connect: vi.fn() }));
vi.mock('wxt/browser', () => ({ browser: { runtime } }));

afterEach(() => {
  cleanup();
  runtime.connect.mockReset();
  vi.useRealTimers();
});

function Editor() {
  const { state, phase, submit, send } = useRoom();
  const roster = createRoster(state);
  const composer = useComposer(state, roster, submit, () => undefined);
  return (
    <ChatComposer
      room={state}
      online={phase === 'online'}
      roster={roster}
      composer={composer}
      send={send}
      showShortcuts={false}
    />
  );
}

// 포트 양쪽의 전달 시점만 제어하고 입력창과 워커의 접수 판단은 그대로 실행한다.
function setup() {
  let receive: (message: unknown) => void;
  let disconnect: () => void;
  const postMessage = vi.fn();
  runtime.connect.mockReturnValue({
    postMessage,
    disconnect: vi.fn(),
    onMessage: {
      addListener: (listener: typeof receive) => {
        receive = listener;
      },
    },
    onDisconnect: {
      addListener: (listener: typeof disconnect) => {
        disconnect = listener;
      },
    },
  });
  render(<Editor />);
  const session = createSession((state) => receive(state));
  const send = vi.fn();
  const chatGPT = { send, supportsImages: true };
  const gemini = { send, supportsImages: true };
  act(() => {
    session.connect('A', chatGPT);
    session.receive(chatGPT, { type: 'status', model: 'chatgpt', ready: true });
    session.connect('B', gemini);
    session.receive(gemini, { type: 'status', model: 'gemini', ready: true });
  });

  function lastRequest() {
    const message = panelMessage.parse(postMessage.mock.lastCall?.[0]);
    if (message.type !== 'submit') throw new Error('접수를 요청하지 않았어요.');
    return message;
  }
  function deliver() {
    const { command, requestId } = lastRequest();
    receive({ type: 'receipt', requestId, accepted: session.dispatch(command) });
  }
  return {
    session,
    send,
    postMessage,
    lastRequest,
    deliver,
    acknowledge: (requestId: string) => receive({ type: 'receipt', requestId, accepted: true }),
    dropTab: () => session.disconnect(gemini),
    dropPort: () => disconnect(),
  };
}

const input = () => screen.getByRole('combobox');
const button = (name: string) => screen.getByRole('button', { name });
const write = (value: string) => fireEvent.change(input(), { target: { value } });
async function attach(name: string) {
  const file = new File(['abc'], name, { type: 'text/plain' });
  fireEvent.change(screen.getByLabelText('파일 첨부'), { target: { files: [file] } });
  await screen.findByText(name);
}

test.each(['토론시키기', '보내기'])(
  '%s 클릭 직후 참여 탭이 끊기면 글과 파일을 남긴다',
  async (action) => {
    const worker = setup();
    const draft = '@ChatGPT @Gemini 비용 비교';
    write(draft);
    if (action === '보내기') await attach('비용.txt');
    fireEvent.click(button(action));
    await act(async () => {
      worker.dropTab();
      worker.deliver();
    });
    expect(worker.send).not.toHaveBeenCalled();
    expect(input()).toHaveProperty('value', draft);
    if (action === '보내기') expect(screen.getByText('비용.txt')).toBeTruthy();
  },
);

test('접수 전 중복 요청과 다른 ID의 결과를 무시하고 새 글과 교체한 파일을 보존한다', async () => {
  const worker = setup();
  write('@ChatGPT 첫 질문');
  await attach('처음.txt');
  fireEvent.click(button('보내기'));
  await act(async () => worker.acknowledge(crypto.randomUUID()));
  expect(input()).toHaveProperty('value', '@ChatGPT 첫 질문');
  fireEvent.click(button('보내기'));
  expect(worker.postMessage).toHaveBeenCalledTimes(1);
  write('@ChatGPT 다음 질문');
  fireEvent.click(button('첨부 파일 제거'));
  await attach('교체.txt');
  await act(async () => worker.deliver());
  expect(worker.send).toHaveBeenCalledTimes(1);
  expect(input()).toHaveProperty('value', '@ChatGPT 다음 질문');
  expect(screen.getByText('교체.txt')).toBeTruthy();
  act(() => worker.session.stopAll('중단'));
});

test('끼어들기 접수 전에 토론이 끝나면 원래 질문과 미전송 발언을 모두 남긴다', async () => {
  const worker = setup();
  write('다음 질문');
  act(() => {
    worker.session.dispatch({ type: 'debate', speakers: ['A', 'B'], topic: '첫 주제' });
  });
  write('추가 의견');
  fireEvent.click(button('보내기'));
  await act(async () => {
    worker.session.stopAll('중단');
    worker.deliver();
  });
  expect(screen.getByText('추가 의견')).toBeTruthy();
  expect(input()).toHaveProperty('value', '다음 질문');
});

test('접수 시간 초과 후 재시도에 이전 결과가 오거나 포트가 끊겨도 지우지 않는다', async () => {
  vi.useFakeTimers();
  const worker = setup();
  write('첫 주제');
  fireEvent.click(button('토론시키기'));
  const previous = worker.lastRequest();
  await act(async () => {
    vi.advanceTimersByTime(5000);
  });
  expect(input()).toHaveProperty('value', '첫 주제');
  write('새 주제');
  fireEvent.click(button('토론시키기'));
  expect(worker.lastRequest().requestId).not.toBe(previous.requestId);
  await act(async () => worker.acknowledge(previous.requestId));
  expect(button('토론시키기')).toHaveProperty('disabled', true);
  await act(async () => worker.dropPort());
  expect(input()).toHaveProperty('value', '새 주제');
});
