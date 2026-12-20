import { expect, test, vi } from 'vitest';
import { createSession } from '@/features/chat/background/session';
import type { Member, Room, TabRequest } from '@/shared/protocol';

function setup() {
  const updates: Room[] = [];
  const session = createSession((room) => updates.push(structuredClone(room)));
  function connect(member: Member) {
    const messages: TabRequest[] = [];
    const tab = { send: (message: TabRequest) => messages.push(message) };
    session.connect(member, tab);
    session.receive(tab, { type: 'status', ready: true, model: 'fixture' });
    return { tab, messages };
  }
  const first = connect('A');
  const second = connect('B');
  session.dispatch({ type: 'ask', message: '@A 질문', follow: '다음 질문', rounds: 1 });
  const request = first.messages[0];
  if (request?.type !== 'start') throw new Error('첫 질문이 전송되지 않았습니다.');
  return { session, connect, first, second, id: request.id, latest: () => updates.at(-1) };
}

test('같은 AI의 다른 탭, 이전 턴, 중복 완료 이벤트는 다음 답변을 시작하지 않는다', () => {
  const { session, connect, first, second, id } = setup();
  const duplicate = connect('A');
  session.receive(duplicate.tab, { type: 'snapshot', id, text: '다른 탭' });
  session.receive(first.tab, { type: 'delta', id: crypto.randomUUID(), text: '이전 턴' });
  session.receive(first.tab, { type: 'delta', id, text: '정상 응답' });
  session.receive(first.tab, { type: 'done', id });
  session.receive(first.tab, { type: 'done', id });
  expect(second.messages).toHaveLength(1);
  expect(second.messages[0]).toMatchObject({
    type: 'start',
    prompt: expect.stringContaining('<answer>정상 응답</answer>'),
  });
  session.stopAll('종료');
});

test('연결이 끊어진 뒤 늦게 도착한 완료 이벤트를 무시한다', () => {
  const { session, first, second, id, latest } = setup();
  session.receive(first.tab, { type: 'snapshot', id, text: '일부 응답' });
  session.disconnect(first.tab);
  session.receive(first.tab, { type: 'done', id });
  expect(latest()?.busy).toBe(false);
  expect(latest()?.notice).toBe('탭 연결 끊김');
  expect(second.messages).toHaveLength(0);
});

test('응답 제한 시간이 지나면 해당 턴만 취소하고 후속 질문을 보내지 않는다', () => {
  vi.useFakeTimers();
  try {
    const { first, second, id, latest } = setup();
    vi.advanceTimersByTime(120000);
    expect(first.messages.at(-1)).toEqual({ type: 'cancel', id });
    expect(second.messages).toHaveLength(0);
    expect(latest()?.notice).toBe('응답 시간 초과');
  } finally {
    vi.useRealTimers();
  }
});

test('웹 탭이 중단을 확인할 때까지 다음 전송을 막고 이전 응답을 무시한다', () => {
  const { session, first, second, latest, id } = setup();
  Object.assign(first.tab, { waitsForStop: true });
  session.dispatch({ type: 'stop' });
  expect(latest()?.peers.A?.ready).toBe(false);
  const ask = { type: 'ask', message: '@A 다시 질문', follow: '' } as const;
  session.dispatch(ask);
  expect(first.messages.map((event) => event.type)).toEqual(['start', 'cancel']);
  session.receive(first.tab, { type: 'status', ready: true, model: 'chatgpt' });
  session.dispatch(ask);
  expect(first.messages.at(-1)).toMatchObject({ type: 'start', prompt: '다시 질문' });
  session.receive(first.tab, { type: 'snapshot', id, text: '늦은 응답' });
  session.receive(first.tab, { type: 'done', id });
  expect(latest()?.rows.at(-1)?.text).toBe('');
  expect(second.messages).toHaveLength(0);
  session.stopAll('종료');
});
