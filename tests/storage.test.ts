import { createHistoryWriter, readHistory } from '@/features/chat/background/history';
import { afterEach, expect, test } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';

afterEach(() => {
  fakeBrowser.reset();
});

test('선택한 AI 목록을 로컬 저장소에서 다시 읽을 수 있다', async () => {
  const selectedAgents = ['codex', 'claude'];

  await fakeBrowser.storage.local.set({ selectedAgents });

  expect(await fakeBrowser.storage.local.get('selectedAgents')).toEqual({
    selectedAgents,
  });
});

test('이전 마지막 답변이 지원 종료된 AI여도 대화는 남고 공유 대상만 비운다', async () => {
  const rows = [{ name: '@Muse', text: '이전 답변' }];
  await fakeBrowser.storage.session.set({
    'chat.history': {
      rows,
      latest: { member: 'D', id: crypto.randomUUID() },
      lastAnswer: '이전 답변',
      busy: false,
      notice: '완료',
      pending: [],
    },
  });
  const history = await readHistory();
  expect(history?.rows).toEqual(rows);
  expect(history?.latest).toBeUndefined();
  expect(history?.lastAnswer).toBe('');
});

test('10만 자 답변의 마지막 글자까지 세션 복구와 공유에 유지한다', async () => {
  const lastAnswer = `${'가'.repeat(99_999)}끝`;
  const latest = { member: 'A', id: crypto.randomUUID() } as const;
  await createHistoryWriter()({
    rows: [{ name: '@ChatGPT', text: lastAnswer }],
    latest,
    lastAnswer,
    pending: [],
    busy: false,
    notice: '완료',
  });
  const saved = await readHistory();
  expect(saved?.lastAnswer).toBe(lastAnswer);
  expect(saved?.rows[0]?.text).toBe(lastAnswer);
});

test('기존 서식 문자열만 버리고 이전 공유 본문과 새 Markdown 기록을 함께 복원한다', async () => {
  const old = { name: 'ChatGPT', text: '기존' };
  const current = { name: 'Claude', text: '**현재**', markdown: true };
  await fakeBrowser.storage.session.set({
    'chat.history': {
      rows: [{ ...old, markdown: '**기존**' }, current],
      latest: { member: 'C', id: crypto.randomUUID() },
      lastAnswer: current.text,
      busy: false,
      notice: '완료',
      pending: [],
    },
  });
  const history = await readHistory();
  expect(history?.rows).toEqual([old, current]);
  expect(history?.lastAnswer).toBe(current.text);
});
