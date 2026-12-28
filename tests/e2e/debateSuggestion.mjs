import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const baseline = process.argv.includes('--before');
const extension = resolve(baseline ? '.output/issue39-before' : '.output/chrome-mv3-guest');
const context = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROME_BIN || chromium.executablePath(),
  headless: true,
  args: [
    '--host-resolver-rules=MAP * ~NOTFOUND',
    `--disable-extensions-except=${extension}`,
    `--load-extension=${extension}`,
  ],
});

// 실제 웹 어댑터가 작성한 질문을 기록하고, 테스트에서 답변 완료 시점을 정한다.
async function chatTab(url, editor, template) {
  const tab = await context.newPage();
  await tab.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<form>${editor}<button aria-label="Send">Send</button></form><main></main>`,
    }),
  );
  await tab.goto(url);
  await tab.evaluate((markup) => {
    document.querySelector('form').onsubmit = (event) => {
      event.preventDefault();
      const input = document.querySelector('textarea,[contenteditable]');
      const question = input.value || input.textContent;
      input.value = '';
      input.replaceChildren();
      const turn = document.createElement('section');
      turn.innerHTML = markup + '<button aria-label="Stop">Stop</button>';
      turn.querySelector('.question').textContent = question;
      document.querySelector('main').append(turn);
    };
  }, template);
  const pending = tab.getByRole('button', { name: 'Stop' });
  return {
    questions: tab.locator('.question'),
    fail: () =>
      pending.evaluate((stop) => {
        stop.outerHTML = '<div role="alert">사용량 한도에 도달했습니다</div>';
      }),
    reply: (text) =>
      pending.evaluate((stop, answer) => {
        stop.parentElement.querySelector('.answer').textContent = answer;
        stop.remove();
      }, text),
  };
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
const suggestion = (page) => button(page, '이 답변으로 토론하기');
const debate = (page) => button(page, '토론시키기');
const input = (page) => page.getByLabel('메시지', { exact: true });
async function ask(page, prompt) {
  await input(page).fill(prompt);
  await button(page, '보내기').click();
}

async function capture(page, name) {
  await page.bringToFront();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({
    path: `.output/issue39-${baseline ? 'before' : 'after'}-${name}.png`,
    animations: 'disabled',
  });
}

try {
  context.setDefaultTimeout(12000);
  await context.route(/^https?:/, (route) => route.abort());
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const chatGPT = await chatTab(
    'https://chatgpt.com/',
    '<textarea id="prompt-textarea"></textarea>',
    '<div data-message-author-role="user" class="question"></div><div data-message-author-role="assistant"><div class="markdown answer"></div></div><button aria-label="복사">copy</button>',
  );
  const gemini = await chatTab(
    'https://gemini.google.com/app',
    '<div class="ql-editor" contenteditable="true"></div>',
    '<user-query class="question"></user-query><model-response><message-content><div class="markdown answer"></div></message-content><message-actions><copy-button><button>copy</button></copy-button></message-actions></model-response>',
  );
  const claude = await chatTab(
    'https://claude.ai/new',
    '<div contenteditable="true" data-testid="chat-input"></div>',
    '<article><div data-testid="user-message"><p class="question"></p></div></article><article><div data-testid="assistant-message"><div class="standard-markdown answer"></div><button data-testid="action-bar-copy">Copy</button></div></article>',
  );
  const tabs = [chatGPT, gemini, claude];
  const counts = () => Promise.all(tabs.map((tab) => tab.questions.count()));
  const room = context.pages()[0];
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 360, height: 920 });
  await panel.goto(new URL('/sidepanel.html', worker.url()).href);
  await room.setViewportSize({ width: 1440, height: 1024 });
  await room.goto(new URL('/chat.html', worker.url()).href);
  await room.bringToFront();
  await room.getByText('중계 연결됨').nth(2).waitFor();
  const views = [
    [room, 'chat'],
    [panel, 'sidepanel'],
  ];
  const topic = '공동 구매를 하면 배송비가 절약될까?';
  for (const [page, name] of views) {
    await button(page, '보내기').waitFor();
    assert.equal(await suggestion(page).count(), 0);
    if (!baseline) {
      await debate(page).waitFor();
      assert(await debate(page).isDisabled());
      await input(page).fill(`@ChatGPT ${topic}`);
      assert(await debate(page).isDisabled());
    }
    await input(page).fill(topic);
    if (!baseline) {
      assert(await debate(page).isEnabled());
      assert(await button(page, '보내기').isEnabled());
    }
    await capture(page, `initial-${name}`);
    await input(page).fill('');
  }
  assert.deepEqual(await counts(), [0, 0, 0]);
  await ask(room, '한빛은 25만 원, 다온은 철거 포함 28만 원이야. 어디가 나을까?');
  await chatGPT.reply('철거가 필요 없다면 한빛이 3만 원 저렴해요.');
  await gemini.reply('철거 비용이 3만 원을 넘으면 다온이 유리해요.');
  await room.getByText('중계 연결됨').nth(1).waitFor();
  assert.equal(await suggestion(room).count(), 0);
  await claude.reply('주말 추가 요금도 함께 확인해 보세요.');
  for (const [page, name] of views) {
    await page.getByText('완료', { exact: true }).waitFor();
    if (baseline) assert.equal(await suggestion(page).count(), 0);
    else await suggestion(page).waitFor();
    await capture(page, name);
  }
  assert.deepEqual(await counts(), [1, 1, 1]);
  console.log('PASS delayed group replies, no automatic requests, chat and 360px side panel');

  if (!baseline) {
    await panel.setViewportSize({ width: 320, height: 560 });
    await input(panel).fill('배송비는 얼마일까?');
    for (const action of [suggestion(panel), debate(panel), button(panel, '보내기')]) {
      const rect = await action.boundingBox();
      assert(
        rect && rect.y >= 0 && rect.y + rect.height <= 560,
        '작은 패널에서도 버튼이 보여야 함',
      );
    }
    await input(panel).fill('');
    await panel.setViewportSize({ width: 360, height: 920 });
    await button(panel, '토론 제안 닫기').click();
    await suggestion(room).waitFor({ state: 'hidden' });
  }
  await ask(room, '@ChatGPT 주말 기준이야?');
  await chatGPT.reply('주말 요금은 따로 문의해야 해요.');
  await room.getByText('완료', { exact: true }).waitFor();
  assert.equal(await suggestion(room).count(), 0);
  assert.deepEqual(await counts(), [2, 1, 1]);

  const question = '철거가 5만 원이라면 어느 쪽이 유리할까?';
  const first = '한빛은 총 30만 원이에요.';
  const second = '다온이 2만 원 더 저렴해요.';
  await ask(panel, question);
  await claude.fail();
  await room
    .getByRole('log')
    .getByText(/사용량 제한/)
    .waitFor();
  await chatGPT.reply(first);
  await gemini.reply(second);
  await button(room, '전체 중단').waitFor({ state: 'hidden' });
  assert.deepEqual(await counts(), [3, 2, 2]);
  console.log('PASS one recipient and a group with a failed reply');

  if (!baseline) {
    await suggestion(panel).waitFor();
    await suggestion(room).waitFor();
    const notice = await panel.getByRole('group', { name: '토론 제안' }).innerText();
    assert.match(notice, /ChatGPT, Gemini/);
    assert.doesNotMatch(notice, /Claude/);
    const draftText = '일단 견적서를 다시 확인해 볼게.';
    const draft = `@ChatGPT @Gemini ${draftText}`;
    await input(panel).fill(draft);
    assert(await debate(panel).isEnabled());
    assert(await suggestion(panel).isEnabled());
    const filename = 'draft.txt';
    await panel.getByLabel('파일 첨부', { exact: true }).setInputFiles({
      name: filename,
      mimeType: 'text/plain',
      buffer: Buffer.from('미전송 견적'),
    });
    await panel.getByText(filename).waitFor();
    await suggestion(panel).dblclick();
    await button(room, '일시정지').click();
    await chatGPT.questions.nth(3).waitFor();
    const prompt = await chatGPT.questions.last().textContent();
    for (const expected of [question, first, second]) assert(prompt.includes(expected));
    for (const excluded of [draftText, filename, '미전송 견적', '주말', '사용량 제한', 'Claude']) {
      assert(!prompt.includes(excluded));
    }
    assert.equal(await suggestion(room).count(), 0);
    assert.equal(await suggestion(panel).count(), 0);
    assert.equal(await input(panel).inputValue(), '');
    assert.equal(await panel.getByText(filename).count(), 0);
    await chatGPT.reply('철거비를 포함하면 다온이 유리합니다. NEXT=B');
    await panel.locator('footer').filter({ hasText: '일시정지 중' }).waitFor();
    assert.deepEqual(await counts(), [4, 2, 2]);
    const comment = '출장비도 비교해 줘.';
    await ask(panel, comment);
    await room.getByRole('log').getByText(comment).waitFor();
    await button(room, '재개').click();
    await gemini.questions.nth(2).waitFor();
    assert((await gemini.questions.last().textContent()).includes(comment));
    await gemini.reply('출장비가 2만 원을 넘으면 다시 비교해야 해요. NEXT=A');
    await chatGPT.reply('한빛의 출장비도 확인해야 해요. NEXT=B');
    await gemini.reply('출장비가 같다면 다온을 추천해요.');
    await panel.getByText('토론 완료 4회 발언').waitFor();
    assert.deepEqual(await counts(), [5, 4, 2]);
    assert.equal(await input(panel).inputValue(), draft);
    await panel.getByText(filename).waitFor();
    assert.equal(await suggestion(panel).count(), 0);
    console.log('PASS single start, scoped sharing, pause, join, resume, draft recovery');

    await input(room).fill(`@ChatGPT @Gemini ${topic}`);
    await debate(room).click();
    await button(panel, '일시정지').waitFor();
    await chatGPT.questions.last().filter({ hasText: topic }).waitFor();
    const directPrompt = await chatGPT.questions.last().textContent();
    assert.match(directPrompt, /모종 그룹 토론.*ChatGPT.*Gemini/);
    for (const excluded of [question, first, second, 'Claude']) {
      assert(!directPrompt.includes(excluded));
    }
    assert.deepEqual(await counts(), [6, 4, 2]);
    await chatGPT.reply('함께 주문하면 기본 배송비를 나눌 수 있어요. NEXT=B');
    await gemini.reply('다만 부피가 크면 추가 요금이 붙을 수 있어요. NEXT=A');
    await chatGPT.reply('같은 주소로 보내는 조건을 확인하세요. NEXT=B');
    await gemini.reply('추가 요금이 없다면 공동 구매가 유리해요.');
    await room.getByText('토론 완료 4회 발언').waitFor();
    assert.deepEqual(await counts(), [7, 6, 2]);
    assert.equal(await suggestion(room).count(), 0);
    console.log('PASS direct topic debate with two mentions, without sharing previous answers');

    await button(panel, '첨부 파일 제거').click();
    const attempts = [
      { page: room, subject: '설치비' },
      { page: panel, subject: '보관료' },
    ];
    for (const { page, subject } of attempts) {
      await input(page).fill(`@ChatGPT @Gemini ${subject}`);
    }
    // 한 작업 안에서 두 버튼을 눌러 첫 요청의 결과가 다른 화면에 도착하기 전에 모두 보낸다.
    await room.evaluate(() => {
      const sidepanel = chrome.extension
        .getViews()
        .find((view) => view.location.pathname === '/sidepanel.html');
      for (const view of [window, sidepanel]) {
        const start = Array.from(view.document.querySelectorAll('form button')).find(
          (node) => node.textContent.trim() === '토론시키기',
        );
        if (!start || start.disabled) throw new Error('두 화면 모두 토론을 시작할 수 있어야 해요.');
        start.click();
      }
    });
    for (const { page } of attempts) await button(page, '일시정지').waitFor();
    const received = await chatGPT.questions.nth(7).textContent();
    const accepted = attempts.filter(({ subject }) => received.includes(subject));
    assert.equal(accepted.length, 1);
    assert.deepEqual(await counts(), [8, 6, 2]);
    await chatGPT.reply('첫 의견 NEXT=B');
    await gemini.reply('다른 의견 NEXT=A');
    await chatGPT.reply('보충 의견 NEXT=B');
    await gemini.reply('결론');
    for (const { page, subject } of attempts) {
      await page.getByText('토론 완료 4회 발언').waitFor();
      const expected = page === accepted[0].page ? '' : `@ChatGPT @Gemini ${subject}`;
      assert.equal(await input(page).inputValue(), expected);
    }
    assert.deepEqual(await counts(), [9, 8, 2]);
    console.log('PASS concurrent starts run one debate and preserve the rejected draft');
  }

  await input(room).fill('@ChatGPT @Gemini 다른 견적도 토론해 봐.');
  await button(room, baseline ? '토론 시작' : '토론시키기').click();
  await button(panel, '일시정지').waitFor();
  await chatGPT.questions.last().filter({ hasText: '다른 견적도' }).waitFor();
  await button(panel, '전체 중단').click();
  await room.locator('footer').filter({ hasText: '중단됨' }).waitFor();
  assert.equal(await suggestion(room).count(), 0);
  console.log('PASS keyword debate and stop');
} finally {
  await context.close();
}
