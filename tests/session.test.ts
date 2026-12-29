import { expect, test, vi } from 'vitest';
import { createSession } from '@/features/chat/background/session';
import type { History } from '@/features/chat/background/history';
import type { Member, Room, RoomCommand, TabRequest } from '@/shared/protocol';
import { messageLimit } from '@/shared/textLimits';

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
  expect(session.dispatch(ask)).toBe(false);
  expect(first.messages.map((event) => event.type)).toEqual(['start', 'cancel']);
  session.receive(first.tab, { type: 'status', ready: true, model: 'chatgpt' });
  expect(session.dispatch(ask)).toBe(true);
  expect(first.messages.at(-1)).toMatchObject({ type: 'start', prompt: '다시 질문' });
  session.receive(first.tab, { type: 'snapshot', id, text: '늦은 응답' });
  session.receive(first.tab, { type: 'done', id });
  expect(latest()?.rows.at(-1)?.text).toBe('');
  expect(second.messages).toHaveLength(0);
  session.stopAll('종료');
});

test('참여 탭이 끊기면 토론을 거절하고 두 화면에서 동시에 시작하면 첫 주제만 접수한다', () => {
  const { session, second, connect, latest } = setup();
  session.stopAll('종료');
  const debate: RoomCommand = { type: 'debate', speakers: ['A', 'B'], topic: '첫 주제' };
  session.disconnect(second.tab);
  expect(session.dispatch(debate)).toBe(false);
  expect(latest()?.discussion).toBeUndefined();

  connect('B');
  expect(session.dispatch(debate)).toBe(true);
  expect(session.dispatch({ ...debate, topic: '다른 주제' })).toBe(false);
  expect(latest()?.rows.at(-2)?.text).toBe('첫 주제');
  session.stopAll('종료');
});

test('현재 토론에 접수한 발언만 기록하고 한도 초과와 중단 후 발언은 거절한다', () => {
  const { session, latest } = setup();
  session.stopAll('종료');
  session.dispatch({ type: 'debate', speakers: ['A', 'B'], topic: '견적 비교' });
  const id = latest()?.discussion?.id;
  if (!id) throw new Error('토론 시작 실패');
  const join = { type: 'join', id, message: '배송비도 포함해 줘' } as const;
  expect(session.dispatch(join)).toBe(true);
  expect(session.dispatch({ ...join, message: '가'.repeat(messageLimit) })).toBe(false);
  session.dispatch({ type: 'stop' });
  expect(session.dispatch(join)).toBe(false);
  expect(latest()?.rows.at(-1)?.text).toBe(join.message);
  expect(latest()?.rows.filter((row) => row.text === join.message)).toHaveLength(1);
});

test('지연 안내는 현재 탭과 턴에만 표시하고 완료 전에는 답변을 전달하지 않는다', () => {
  const { session, first, second, connect, latest, id } = setup();
  const duplicate = connect('A');
  const delay = { type: 'tabDelay', id, delayed: true } as const;
  session.receive(duplicate.tab, delay);
  session.receive(first.tab, { ...delay, id: crypto.randomUUID() });
  expect(latest()?.delayedTabs).toEqual([]);
  session.receive(first.tab, { type: 'snapshot', id, text: '작성 중' });
  session.receive(first.tab, delay);
  expect(latest()?.delayedTabs).toEqual(['A']);
  expect(latest()?.rows.at(-1)?.text).toBe('작성 중');
  expect(second.messages).toHaveLength(0);
  session.receive(first.tab, { ...delay, delayed: false });
  expect(latest()?.delayedTabs).toEqual([]);
  session.receive(first.tab, delay);
  session.receive(first.tab, { type: 'done', id });
  session.receive(first.tab, delay);
  expect(latest()?.delayedTabs).toEqual([]);
  expect(second.messages).toHaveLength(1);
  session.stopAll('종료');
});

test('Claude는 단순 지연으로 전환하지 않고 생성 종료 후에도 화면이 갱신되지 않은 턴만 허용한다', () => {
  const { session, connect, latest } = setup();
  session.stopAll('종료');
  const claude = connect('C');
  Object.assign(claude.tab, { id: 42, waitsForStop: true });
  session.dispatch({ type: 'ask', message: '@C 질문', follow: '' });
  const request = claude.messages[0];
  if (request?.type !== 'start') throw new Error('전송 실패');
  const id = request.id;
  const delay = { type: 'tabDelay', id, delayed: true } as const;
  session.receive(claude.tab, delay);
  expect(latest()?.stalledTurnId).toBeUndefined();
  session.receive(claude.tab, { ...delay, canReveal: true });
  expect(session.refreshTarget(id)).toBe(42);
  session.receive(claude.tab, { ...delay, delayed: false });
  expect(session.claimRefresh(id, 42)).toBeUndefined();
  session.receive(claude.tab, { ...delay, canReveal: true });
  const first = session.claimRefresh(id, 42);
  expect(first).toBeDefined();
  expect(session.claimRefresh(id, 42)).toBeUndefined();
  session.render();
  expect(latest()?.stalledTurnId).toBe(id);
  first?.release();
  expect(latest()?.stalledTurnId).toBe(id);
  const retry = session.claimRefresh(id, 42);
  expect(retry).toBeDefined();
  retry?.confirm();
  expect(latest()?.stalledTurnId).toBeUndefined();
  expect(session.refreshTarget(id)).toBeUndefined();
  expect(session.claimRefresh(id, 42)).toBeUndefined();
  session.stopAll('종료');
});

test('Gemini는 지연된 현재 턴이 전환을 허용할 때만 한 번 표시한다', () => {
  const { session, second, latest } = setup();
  session.stopAll('종료');
  Object.assign(second.tab, { id: 24, waitsForStop: true });
  session.dispatch({ type: 'ask', message: '@B 질문', follow: '' });
  const request = second.messages.at(-1);
  if (request?.type !== 'start') throw new Error('질문 전송 실패');
  const delay = { type: 'tabDelay', id: request.id, delayed: true } as const;
  session.receive(second.tab, delay);
  expect(latest()?.stalledTurnId).toBeUndefined();
  session.receive(second.tab, { ...delay, canReveal: true });
  expect(session.refreshTarget(request.id)).toBe(24);
  session.receive(second.tab, { ...delay, canReveal: false });
  expect(session.claimRefresh(request.id, 24)).toBeUndefined();
  expect(latest()?.stalledTurnId).toBeUndefined();
  session.receive(second.tab, { ...delay, canReveal: true });
  const attempt = session.claimRefresh(request.id, 24);
  expect(attempt).toBeDefined();
  attempt?.confirm();
  expect(session.claimRefresh(request.id, 24)).toBeUndefined();
  expect(latest()?.stalledTurnId).toBeUndefined();
  session.stopAll('종료');
});

test('이미지는 선택한 첫 턴에만 보내고 기록과 자동 후속 질문에는 포함하지 않는다', () => {
  const { session, first, second, latest } = setup();
  session.stopAll('종료');
  Object.assign(first.tab, { supportsImages: true });
  const image = { type: 'image/png', base64: 'YWJj' } as const;
  session.dispatch({ type: 'ask', message: '@A 무슨 색?', follow: '다른 의견', rounds: 1, image });
  const request = first.messages.at(-1);
  if (request?.type !== 'start') throw new Error('첫 질문 전송 실패');
  expect(request.image).toEqual(image);
  expect(JSON.stringify(latest())).not.toContain(image.base64);
  session.receive(first.tab, { type: 'snapshot', id: request.id, text: '초록' });
  session.receive(first.tab, { type: 'done', id: request.id });
  expect(second.messages).toHaveLength(1);
  expect(second.messages[0]).not.toHaveProperty('image');
  session.stopAll('종료');
});

test.each([
  ['image/png', 'private-screenshot.png', '[이미지]'],
  ['application/pdf', 'private-report.pdf', '[파일]'],
  ['text/plain', 'private-notes.txt', '[파일]'],
  ['text/markdown', 'private-notes.md', '[파일]'],
  ['text/csv', 'private-records.csv', '[파일]'],
] as const)(
  '%s 첨부는 전달하되 파일명과 원문은 진행 중과 완료 기록에 저장하지 않는다',
  (type, name, marker) => {
    const saved: History[] = [];
    const messages: TabRequest[] = [];
    const session = createSession(
      () => {},
      (history) => saved.push(structuredClone(history)),
    );
    const tab = { supportsImages: true, send: (message: TabRequest) => messages.push(message) };
    session.connect('A', tab);
    session.receive(tab, { type: 'status', model: 'chatgpt', ready: true });
    const contents = 'PRIVATE-ATTACHMENT-CONTENTS';
    const attachment = { type, name, base64: Buffer.from(contents).toString('base64') };
    session.dispatch({
      type: 'ask',
      message: '@A 파일을 확인해 줘',
      follow: '',
      image: attachment,
    });
    const request = messages.at(-1);
    if (request?.type !== 'start') throw new Error('첨부 질문 전송 실패');
    expect(request.image).toEqual(attachment);
    expect(saved.at(-1)?.busy).toBe(true);
    session.receive(tab, { type: 'snapshot', id: request.id, text: '파일 확인 완료' });
    session.receive(tab, { type: 'done', id: request.id });
    expect(saved.at(-1)?.busy).toBe(false);
    expect(saved.at(-1)?.rows.some((row) => row.text.includes(`${marker} 파일을 확인해 줘`))).toBe(
      true,
    );
    expect(saved.at(-1)?.rows.at(-1)?.text).toBe('파일 확인 완료');
    const snapshots = JSON.stringify(saved);
    expect(snapshots).not.toContain(name);
    expect(snapshots).not.toContain(contents);
    expect(snapshots).not.toContain(attachment.base64);
    session.stopAll('종료');
  },
);

test.each(['progress', 'stop', 'disconnect', 'done'] as const)(
  '첨부 상태를 서비스 워커에서 확인하고 %s 이후에는 재확인하지 않는다',
  (ending) => {
    vi.useFakeTimers();
    try {
      const { session, first } = setup();
      session.stopAll('종료');
      Object.assign(first.tab, { supportsImages: true });
      session.dispatch({
        type: 'ask',
        message: '@A 문서 확인',
        follow: '',
        image: { name: 'test.txt', type: 'text/plain', base64: 'YWJj' },
      });
      const request = first.messages.at(-1);
      if (request?.type !== 'start') throw new Error('첨부 질문 전송 실패');
      vi.advanceTimersByTime(1000);
      expect(first.messages.at(-1)).toEqual({ type: 'checkAttachment', id: request.id });
      if (ending === 'progress')
        session.receive(first.tab, { type: 'progress', id: request.id, stage: 'clicked' });
      if (ending === 'stop') session.stopAll('중단');
      if (ending === 'disconnect') session.disconnect(first.tab);
      if (ending === 'done') session.receive(first.tab, { type: 'done', id: request.id });
      const count = first.messages.length;
      vi.advanceTimersByTime(3000);
      expect(first.messages).toHaveLength(count);
      session.stopAll('종료');
    } finally {
      vi.useRealTimers();
    }
  },
);

test('긴 스트리밍 도중에는 무응답 시간을 갱신하고 완료 시 최신 전문을 즉시 전달한다', () => {
  vi.useFakeTimers();
  try {
    const { session, first, second, id, latest } = setup();
    const answer = '나'.repeat(99_999);
    vi.advanceTimersByTime(119_000);
    session.receive(first.tab, { type: 'snapshot', id, text: answer });
    vi.advanceTimersByTime(2_000);
    expect(latest()?.rows.at(-1)?.text).toBe(answer);
    session.receive(first.tab, { type: 'delta', id, text: '끝' });
    session.receive(first.tab, { type: 'done', id });
    expect(second.messages[0]).toMatchObject({ prompt: expect.stringContaining(`${answer}끝`) });
    session.stopAll('종료');
  } finally {
    vi.useRealTimers();
  }
});

test('10만 자를 넘으면 앞부분과 이유를 남기고 후속 전달을 막는다', () => {
  const { session, first, second, id, latest } = setup();
  const answer = 'x'.repeat(100_000);
  session.receive(first.tab, { type: 'snapshot', id, text: answer });
  session.receive(first.tab, { type: 'delta', id, text: '초과' });
  session.receive(first.tab, { type: 'done', id });
  expect(latest()?.rows.at(-1)?.text.startsWith(answer)).toBe(true);
  expect(latest()?.notice).toContain('100,000자');
  expect(latest()?.busy).toBe(false);
  expect(second.messages).toHaveLength(0);
});

test('다른 탭의 대화가 24행을 넘어도 진행 중인 긴 답변은 사라지지 않는다', () => {
  const { session, first, second, id, latest } = setup();
  const text = '답'.repeat(100_000);
  session.receive(first.tab, { type: 'snapshot', id, text });
  for (let index = 0; index < 15; index += 1) {
    session.dispatch({ type: 'ask', message: '@B 별도 질문', follow: '' });
    const request = second.messages.at(-1);
    if (request?.type !== 'start') throw new Error('개별 질문 누락');
    session.receive(second.tab, { type: 'snapshot', id: request.id, text: '완료' });
    session.receive(second.tab, { type: 'done', id: request.id });
  }
  expect(latest()?.rows.length).toBeLessThanOrEqual(25);
  expect(latest()?.rows.some((row) => row.text === text)).toBe(true);
  session.stopAll('종료');
});

test('긴 답변의 갱신을 모아서 표시하고 중단하면 예약된 화면 갱신도 취소한다', () => {
  vi.useFakeTimers();
  try {
    const { session, first, id, latest } = setup();
    const before = latest();
    for (let length = 5000; length <= 5010; length += 1) {
      session.receive(first.tab, { type: 'snapshot', id, text: '가'.repeat(length) });
    }
    expect(latest()).toBe(before);
    vi.advanceTimersByTime(100);
    expect(latest()?.rows.at(-1)?.text.length).toBe(5010);
    session.receive(first.tab, { type: 'delta', id, text: '끝' });
    session.stopAll('종료');
    const stopped = latest();
    expect(stopped?.rows.at(-1)?.text).toContain('끝');
    vi.advanceTimersByTime(120_000);
    expect(latest()).toBe(stopped);
  } finally {
    vi.useRealTimers();
  }
});

test('다른 탭과 이전 요청의 오류를 무시하고 해당 요청에만 실패 이유를 표시한다', () => {
  const { session, first, second, id, latest } = setup();
  session.receive(first.tab, { type: 'waiting', id });
  session.receive(second.tab, { type: 'failed', id, reason: 'login' });
  session.receive(first.tab, { type: 'failed', id: crypto.randomUUID(), reason: 'login' });
  expect(latest()?.busy).toBe(true);
  session.receive(first.tab, { type: 'failed', id, reason: 'inputLength' });
  expect(latest()?.rows.at(-1)?.text).toContain('입력 길이');
  expect(latest()?.rows.at(-1)?.text).not.toContain('전송 확인 중');
  expect(second.messages).toHaveLength(0);
});

test.each([
  ['clicked', '중복 전송'],
  ['posted', '답변 갱신'],
] as const)('웹 전송 단계 %s에 맞춰 시간 초과를 안내한다', (stage, advice) => {
  vi.useFakeTimers();
  try {
    const { session, first, id, latest } = setup();
    Object.assign(first.tab, { waitsForStop: true });
    session.receive(first.tab, { type: 'progress', id, stage });
    vi.advanceTimersByTime(120000);
    expect(latest()?.notice).toContain(advice);
  } finally {
    vi.useRealTimers();
  }
});

test('동시 전송에서 한 탭의 실패는 다른 탭의 답변을 중단하지 않는다', () => {
  const { session, first, second, latest } = setup();
  session.stopAll('종료');
  session.dispatch({ type: 'ask', message: '@A @B 동시에', rounds: 0, follow: '' });
  const a = first.messages.at(-1);
  const b = second.messages.at(-1);
  if (a?.type !== 'start' || b?.type !== 'start') throw new Error('동시 전송 실패');
  session.receive(first.tab, { type: 'failed', id: a.id, reason: 'usageLimit' });
  expect(latest()?.busy).toBe(true);
  session.receive(second.tab, { type: 'snapshot', id: b.id, text: '정상 답변' });
  session.receive(second.tab, { type: 'done', id: b.id });
  expect(latest()?.rows.at(-2)?.text).toContain('사용량 제한');
  expect(latest()?.rows.at(-1)?.text).toBe('정상 답변');
  expect(latest()?.busy).toBe(false);
});

test('마지막 Markdown 본문 하나를 표시하고 다음 AI에도 동일하게 전달한다', () => {
  const { session, first, second, id, latest } = setup();
  const text = '업체 한빛';
  const markdown = '업체 [한빛](https://example.org)';
  session.receive(first.tab, { type: 'snapshot', id, text, markdown: true });
  session.receive(first.tab, {
    type: 'snapshot',
    id,
    text: markdown,
    markdown: true,
    formatOnly: true,
  });
  expect(latest()?.rows.at(-1)).toMatchObject({ text: markdown, markdown: true });
  session.receive(first.tab, { type: 'done', id });
  expect(second.messages[0]).toMatchObject({
    type: 'start',
    prompt: expect.stringContaining('<answer>업체 [한빛](https://example.org)</answer>'),
  });
  session.stopAll('종료');
});

test('서식만 변경되면 타임아웃을 연장하지 않고 중단 메시지를 보존한다', () => {
  vi.useFakeTimers();
  try {
    const { session, first, id, latest } = setup();
    const text = '응답';
    session.receive(first.tab, { type: 'snapshot', id, text, markdown: true });
    vi.advanceTimersByTime(110_000);
    session.receive(first.tab, {
      type: 'snapshot',
      id,
      text: '**응답**',
      markdown: true,
      formatOnly: true,
    });
    vi.advanceTimersByTime(10_000);
    expect(latest()?.rows.at(-1)?.text).toContain('응답 시간 초과');
    expect(latest()?.rows.at(-1)?.markdown).toBeUndefined();
  } finally {
    vi.useRealTimers();
  }
});

test('토론에서 발언용 텍스트를 요청하고 다음 발언자 표식을 제거한다', () => {
  const { session, first, second, latest } = setup();
  session.stopAll('종료');
  session.dispatch({ type: 'debate', speakers: ['A', 'B'], topic: '비용 비교' });
  const turn = first.messages.at(-1);
  if (turn?.type !== 'start') throw new Error('토론 시작 실패');
  expect(turn.speech).toBe(true);
  session.receive(first.tab, {
    type: 'snapshot',
    id: turn.id,
    text: '기본 비용 NEXT=B',
    markdown: true,
  });
  expect(latest()?.rows.at(-1)?.text).toBe('기본 비용');
  expect(latest()?.rows.at(-1)?.markdown).toBeUndefined();
  session.receive(first.tab, { type: 'done', id: turn.id });
  expect(second.messages[0]).toMatchObject({
    type: 'start',
    prompt: expect.stringContaining('발언 기본 비용'),
  });
  expect(second.messages[0]).toMatchObject({ prompt: expect.not.stringContaining('example.org') });
  session.stopAll('종료');
});
