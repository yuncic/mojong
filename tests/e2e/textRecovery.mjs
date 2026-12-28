import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';

// hidden-long.mjs와 같이 Playwright가 비활성 탭에도 포커스를 강제하지 않도록 한다.
const hooks = registerHooks({
  load(url, context, nextLoad) {
    const result = nextLoad(url, context);
    if (!url.endsWith('/playwright-core/lib/coreBundle.js')) return result;
    const source = result.source
      .toString()
      .replace(
        '"Emulation.setFocusEmulationEnabled", { enabled: true }',
        '"Emulation.setFocusEmulationEnabled", { enabled: false }',
      );
    return { ...result, source };
  },
});
const { chromium } = await import('playwright');
hooks.deregister();

const extension = resolve('.output/chrome-mv3-guest');
const context = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROME_BIN || chromium.executablePath(),
  headless: false,
  args: [
    '--host-resolver-rules=MAP * ~NOTFOUND',
    `--disable-extensions-except=${extension}`,
    `--load-extension=${extension}`,
  ],
});

async function chatTab(url, editor, markup, replies) {
  const tab = await context.newPage();
  await tab.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<form>${editor}<button aria-label="Send">Send</button></form><main></main>`,
    }),
  );
  await tab.goto(url);
  await tab.evaluate(
    ({ markup, replies }) => {
      window.prompts = [];
      document.querySelector('form').onsubmit = (event) => {
        event.preventDefault();
        const input = document.querySelector('textarea,[contenteditable]');
        const prompt = input.value || input.textContent;
        window.prompts.push(prompt);
        window.draftSince = performance.now();
        // Gemini는 첫 전송을 받은 뒤에도 탭을 선택할 때까지 원문을 입력창에 둔다.
        const stalledGemini = location.pathname === '/app' && window.prompts.length === 1;
        if (!window.keepDraft && !stalledGemini) {
          input.value = '';
          input.replaceChildren();
        }
        const render = () => {
          if (stalledGemini && input.textContent === prompt) input.replaceChildren();
          const turn = document.createElement('section');
          turn.innerHTML = markup;
          turn.querySelector('.question').textContent = prompt;
          turn.querySelector('.answer').textContent = replies.shift();
          document.querySelector('main').append(turn);
        };
        // Claude는 첫 발언에만 주소가 바뀐다.
        const newChat = location.pathname === '/new';
        if (newChat) history.replaceState({}, '', '/chat/test-text');
        if (document.hidden && (newChat || stalledGemini || window.keepDraft)) {
          document.addEventListener('visibilitychange', render, { once: true });
          return;
        }
        render();
      };
    },
    { markup, replies },
  );
  return tab;
}

try {
  context.setDefaultTimeout(22000);
  await context.route(/^https?:/, (route) => route.abort());
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const room = context.pages()[0];
  await room.goto(new URL('/chat.html', worker.url()).href);
  const other = await context.newPage();
  const chatGPT = await chatTab(
    'https://chatgpt.com/',
    '<textarea id="prompt-textarea"></textarea>',
    '<div data-message-author-role="user" class="question"></div><div data-message-author-role="assistant" class="answer"></div><button aria-label="복사">copy</button>',
    ['철거비도 비교하세요.', '추가 비용을 합산하세요.'],
  );
  const gemini = await chatTab(
    'https://gemini.google.com/app',
    '<div class="ql-editor" contenteditable="true"></div>',
    '<user-query class="question"></user-query><model-response><message-content><div class="markdown answer"></div></message-content><message-actions><copy-button><button>copy</button></copy-button></message-actions></model-response>',
    ['운반비도 확인하세요.', '최종 견적을 받으세요.'],
  );
  const claude = await chatTab(
    'https://claude.ai/new',
    '<div data-testid="chat-input" contenteditable="true"></div>',
    '<article><div data-testid="user-message"><p class="question"></p></div></article><article><div data-testid="assistant-message"><div class="standard-markdown answer"></div></div><button data-testid="action-bar-copy">copy</button></article>',
    [
      '기본 견적은 한빛이 유리해요.',
      '출장비도 비교하세요.',
      '확인했어요.',
      '철거비는 5만 원이에요.',
    ],
  );
  const waitForDelay = (service) =>
    room.waitForFunction(
      (name) => document.querySelector('aside[role=status]')?.textContent.includes(name),
      service,
      { polling: 250 },
    );
  const waitForHeldDraft = (tab) =>
    tab.waitForFunction(() => performance.now() - window.draftSince >= 10000, null, {
      polling: 250,
    });
  const activeId = () =>
    room.evaluate(
      async () => (await chrome.tabs.query({ currentWindow: true, active: true }))[0].id,
    );
  async function focusRoom() {
    await room.evaluate(async () => {
      const tab = await chrome.tabs.getCurrent();
      await chrome.windows.update(tab.windowId, { focused: true });
      await chrome.tabs.update(tab.id, { active: true });
    });
    await room.waitForFunction(
      async () => document.hasFocus() && (await chrome.windows.getCurrent()).focused,
    );
  }
  await gemini.bringToFront();
  const geminiId = await activeId();
  await claude.bringToFront();
  const claudeId = await activeId();
  await focusRoom();
  const roomId = await room.evaluate(async () => {
    const tab = await chrome.tabs.getCurrent();
    window.activations = [];
    chrome.tabs.onActivated.addListener(({ tabId }) => window.activations.push(tabId));
    return tab.id;
  });
  // 답변 수신과 탭 복귀는 별개다. 직접 포커스를 옮기지 않고 실제 복귀를 기다린다.
  async function expectReturn(activations) {
    await room.waitForFunction(
      (count) => document.hasFocus() && window.activations.length >= count,
      activations.length,
      { polling: 250 },
    );
    assert.equal(await activeId(), roomId);
    assert.deepEqual(await room.evaluate(() => window.activations), activations);
  }
  await room.getByText('중계 연결됨').nth(2).waitFor();
  assert(await claude.evaluate(() => document.hidden));
  const input = room.getByLabel('메시지', { exact: true });
  await input.fill('@Claude @ChatGPT @Gemini 견적을 어떻게 비교할까?');
  await room.getByRole('button', { name: '토론시키기', exact: true }).click();
  await claude.waitForURL('https://claude.ai/chat/test-text');
  await other.bringToFront();
  const otherId = await activeId();
  await waitForDelay('Claude');
  assert.equal(await activeId(), otherId);
  assert.equal(await claude.locator('article, button[aria-label="Stop"]').count(), 0);
  assert.equal(await claude.locator('[contenteditable]').textContent(), '');
  assert.deepEqual(await room.evaluate(() => window.activations), [otherId]);

  await focusRoom();
  await gemini.waitForFunction(() => window.prompts.length === 1, null, { polling: 250 });
  const geminiEditor = gemini.locator('.ql-editor');
  assert.equal(gemini.url(), 'https://gemini.google.com/app');
  assert(await gemini.evaluate(() => document.hidden));
  assert.equal(
    await gemini.locator('user-query, model-response, button[aria-label="Stop"]').count(),
    0,
  );
  assert.equal(await geminiEditor.textContent(), await gemini.evaluate(() => window.prompts[0]));
  await room.getByText('토론 완료 6회 발언').waitFor();
  const expectedActivations = [otherId, roomId, claudeId, roomId, geminiId, roomId];
  await expectReturn(expectedActivations);
  const prompts = await chatGPT.evaluate(() => window.prompts);
  assert.equal(prompts.length, 2);
  assert.match(prompts[0], /기본 견적은 한빛이 유리해요/);
  const geminiPrompts = await gemini.evaluate(() => window.prompts);
  assert.equal(geminiPrompts.length, 2);
  assert.match(geminiPrompts[0], /철거비도 비교하세요/);
  assert.deepEqual(await gemini.locator('.question').allTextContents(), geminiPrompts);
  const claudePrompts = await claude.evaluate(() => window.prompts);
  assert.equal(claudePrompts.length, 2);
  assert.match(claudePrompts[1], /운반비도 확인하세요/);
  console.log('PASS Claude and Gemini each return once and complete all six speeches');

  await input.fill('@Claude 확인 부탁해.');
  await room.getByRole('button', { name: '보내기', exact: true }).click();
  await room.getByText('완료', { exact: true }).waitFor();
  await room.getByText('확인했어요.', { exact: true }).waitFor();
  assert.equal(await claude.evaluate(() => window.prompts.length), 3);
  assert.deepEqual(await room.evaluate(() => window.activations), expectedActivations);
  console.log('PASS normal Claude text reply without switching tabs');

  const followUp = '철거비는 얼마야?';
  await claude.evaluate(() => {
    window.keepDraft = true;
  });
  await input.fill(`@Claude ${followUp}`);
  await room.getByRole('button', { name: '보내기', exact: true }).click();
  await waitForDelay('Claude');
  await waitForHeldDraft(claude);
  assert.equal(claude.url(), 'https://claude.ai/chat/test-text');
  assert.equal(await claude.locator('button[aria-label="Stop"]').count(), 0);
  assert.equal(await claude.locator('.question').count(), 3);
  const editor = claude.locator('[contenteditable]');
  assert.equal(await editor.textContent(), followUp);
  assert.deepEqual(await room.evaluate(() => window.activations), expectedActivations);
  await focusRoom();
  await editor.evaluate((element) => element.replaceChildren());
  await room.getByText('철거비는 5만 원이에요.', { exact: true }).waitFor();
  await room.getByText('완료', { exact: true }).waitFor();
  const finalActivations = [...expectedActivations, claudeId, roomId];
  await expectReturn(finalActivations);
  assert.deepEqual(await claude.evaluate(() => window.prompts.slice(3)), [followUp]);
  assert.equal(await claude.locator('.question').last().textContent(), followUp);
  console.log('PASS same Claude chat waits for the editor to clear, reveals once and returns');

  await focusRoom();
  await gemini.evaluate(() => {
    window.keepDraft = true;
  });
  const changedDraft = '다른 업체에도 문의할 예정이에요.';
  await input.fill('@Gemini 운반비는 얼마야?');
  await room.getByRole('button', { name: '보내기', exact: true }).click();
  await gemini.waitForFunction(() => window.prompts.length === 3, null, { polling: 250 });
  await geminiEditor.evaluate((editor, draft) => {
    editor.textContent = draft;
    window.draftSince = performance.now();
    editor.dispatchEvent(new InputEvent('input', { bubbles: true }));
  }, changedDraft);
  await waitForDelay('Gemini');
  await waitForHeldDraft(gemini);
  assert.equal(await activeId(), roomId);
  assert.equal(await geminiEditor.textContent(), changedDraft);
  assert.deepEqual(await room.evaluate(() => window.activations), finalActivations);
  await room.getByRole('button', { name: '전체 중단' }).click();
  await room.locator('footer').filter({ hasText: '중단됨' }).waitFor();
  assert.equal(await geminiEditor.textContent(), changedDraft);
  assert.deepEqual(await gemini.evaluate(() => window.prompts.slice(2)), ['운반비는 얼마야?']);
  assert.deepEqual(await room.evaluate(() => window.activations), finalActivations);
  console.log('PASS a changed Gemini draft blocks tab selection and survives cancellation');
} finally {
  await context.close();
}
