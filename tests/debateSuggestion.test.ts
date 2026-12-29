import { afterEach, expect, test, vi } from 'vitest';
import { createSession } from '@/features/chat/background/session';
import type { History } from '@/features/chat/background/history';
import { command, room, type Member, type Room, type TabRequest } from '@/shared/protocol';

afterEach(() => vi.useRealTimers());

function setup() {
  let latest: Room;
  let saved: History;
  const session = createSession(
    (state) => {
      latest = room.parse(state);
    },
    (history) => {
      saved = structuredClone(history);
    },
  );
  function connect(member: Member) {
    const starts: Extract<TabRequest, { type: 'start' }>[] = [];
    const tab = {
      supportsImages: true,
      send(message: TabRequest) {
        if (message.type === 'start') starts.push(message);
      },
    };
    session.connect(member, tab);
    session.receive(tab, { type: 'status', ready: true, model: 'fixture' });
    function reply(text: string) {
      const id = starts.at(-1)!.id;
      session.receive(tab, { type: 'snapshot', id, text, markdown: true });
      session.receive(tab, { type: 'done', id });
    }
    return { tab, starts, reply };
  }
  const first = connect('A');
  const second = connect('B');
  const third = connect('C');
  function ask(message: string) {
    session.dispatch({ type: 'ask', message, follow: '' });
  }
  return {
    session,
    first,
    second,
    third,
    ask,
    connect,
    suggestion: () => latest.suggestion,
    restore: () => session.restore(saved),
  };
}

test.each(['실패', '중단', '시간 초과', '빈 답변'])(
  '%s 응답은 빼고 완료된 원문만 한 번 공유한다',
  (outcome) => {
    vi.useFakeTimers();
    const { session, first, second, third, suggestion } = setup();
    session.dispatch({
      type: 'ask',
      message: '@A @B @C 원래 질문',
      follow: '',
      image: { name: '견적.txt', type: 'text/plain', base64: 'YWJj' },
    });
    second.reply('두 번째 원문');
    first.reply('첫 번째 원문');
    const id = third.starts[0]!.id;
    session.receive(third.tab, { type: 'snapshot', id, text: '미완성' });
    expect(suggestion()).toBeUndefined();
    if (outcome === '실패') session.receive(third.tab, { type: 'failed', id });
    if (outcome === '중단') session.dispatch({ type: 'stop', member: 'C' });
    if (outcome === '시간 초과') vi.advanceTimersByTime(120_000);
    if (outcome === '빈 답변') third.reply('  ');
    session.receive(third.tab, { type: 'done', id });
    expect(suggestion()?.speakers).toEqual(['A', 'B']);
    expect(first.starts).toHaveLength(1);
    const event = { type: 'discussAnswers', id: suggestion()!.id } as const;
    session.dispatch(event);
    session.dispatch(event);
    expect(first.starts).toHaveLength(2);
    const speech = first.starts[1]!;
    expect(speech.image).toBeUndefined();
    for (const source of ['원래 질문', '첫 번째 원문', '두 번째 원문'])
      expect(speech.prompt).toContain(source);
    expect(speech.prompt).not.toMatch(/미완성|견적.txt|YWJj/);
    session.dispatch({ type: 'stop' });
    session.dispatch(event);
    expect(first.starts).toHaveLength(2);
    expect(suggestion()).toBeUndefined();
  },
);

test('질문 본문이 같고 이전 응답이 늦게 도착해도 마지막 전송에 속한 답변만 사용한다', () => {
  const { first, second, third, ask, suggestion, session } = setup();
  ask('@A @B 가격은?');
  second.reply('과거 가격');
  ask('@B @C 가격은?');
  first.reply('지연된 과거 가격');
  second.reply('현재 가격');
  third.reply('지금 가격');
  expect(suggestion()?.speakers).toEqual(['B', 'C']);
  session.dispatch({ type: 'discussAnswers', id: suggestion()!.id });
  expect(second.starts.at(-1)!.prompt).not.toContain('과거');
  session.dispatch({ type: 'stop' });
});

test.each(['닫기', '방 종료', '기록 복원', '탭 교체', '새 질문', '키워드 토론'])(
  '%s 후 이전 제안을 다시 실행하지 않는다',
  (action) => {
    const { first, second, ask, session, suggestion, restore, connect } = setup();
    ask('@A @B 질문');
    first.reply('답1');
    second.reply('답2');
    const id = suggestion()!.id;
    if (action === '닫기') session.dispatch({ type: 'dismissSuggestion', id });
    if (action === '방 종료') session.closeRoom();
    if (action === '기록 복원') restore();
    if (action === '탭 교체') {
      session.disconnect(first.tab);
      connect('A');
    }
    if (action === '새 질문') {
      ask('@B 질문');
      second.reply('또 다른 답');
    }
    if (action === '키워드 토론') {
      session.dispatch({ type: 'debate', speakers: ['A', 'B'], topic: '토론해 봐' });
      session.dispatch({ type: 'stop' });
    }
    session.render();
    expect(suggestion()).toBeUndefined();
    session.dispatch({ type: 'discussAnswers', id });
    expect(first.starts).toHaveLength(action === '키워드 토론' ? 2 : 1);
  },
);

test('최신 제안만 선택하고 전송할 원문과 참여자는 서비스 워커에서 정한다', () => {
  const { first, second, ask, session, suggestion } = setup();
  for (const type of ['discussAnswers', 'dismissSuggestion']) {
    expect(command.safeParse({ type }).success).toBe(false);
  }
  ask('@A @B 비교');
  first.reply('가'.repeat(100_000));
  second.reply('나'.repeat(100_000));
  expect(suggestion()?.sharing).toBe('excerpt');
  const oldId = suggestion()!.id;
  ask('@A @B 비교');
  first.reply('새 답');
  second.reply('새 답');
  session.dispatch({ type: 'discussAnswers', id: oldId });
  expect(first.starts).toHaveLength(2);
  expect(suggestion()?.sharing).toBe('full');
  const id = suggestion()!.id;
  expect(
    command.parse({ type: 'discussAnswers', id, speakers: ['C'], topic: '다른 질문' }),
  ).toEqual({ type: 'discussAnswers', id });
});

test('같은 탭에서 다른 대화로 이동하면 원래 탭이 다시 준비돼도 제안을 복원하지 않는다', () => {
  const { first, second, ask, session, suggestion } = setup();
  ask('@A @B 비교');
  first.reply('가');
  second.reply('나');
  const id = suggestion()!.id;
  session.receive(first.tab, {
    type: 'status',
    model: 'fixture',
    ready: false,
    error: '새 채팅 필요',
  });
  session.receive(first.tab, { type: 'status', model: 'fixture', ready: true });
  session.dispatch({ type: 'discussAnswers', id });
  expect(suggestion()).toBeUndefined();
  expect(first.starts).toHaveLength(1);
});

test('각 참여자의 첫 발언에 세 Markdown 답변을 그대로 전달한다', () => {
  const { first, second, third, ask, session, suggestion } = setup();
  ask('@A @B @C 비교');
  const answers = [
    '| 업체 | 금액 |\n| --- | --- |\n| 한빛 | 21 |',
    '```python\nreturn cost\n```',
    '**다온**',
  ];
  const participants = [first, second, third];
  participants.forEach((agent, index) => agent.reply(answers[index]!));
  session.dispatch({ type: 'discussAnswers', id: suggestion()!.id });
  for (const [index, agent] of participants.entries()) {
    const speech = agent.starts[1]!;
    expect(speech.speech).toBe(true);
    for (const answer of answers) expect(speech.prompt).toContain(answer);
    agent.reply(`비교 NEXT=${['B', 'C', 'A'][index]}`);
  }
  session.dispatch({ type: 'stop' });
});
