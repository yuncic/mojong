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
