import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { serve } from '../../tools/poc/serve.mjs';
import assert from 'node:assert/strict';
const extension = resolve('.output/chrome-mv3');
const servers = [];
let ctx;
try {
  for (const port of [4177, 4178]) {
    servers.push(await serve(port));
  }
  ctx = await chromium.launchPersistentContext('', {
    executablePath: process.env.CHROME_BIN || chromium.executablePath(),
    headless: false,
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      '--window-size=1200,900',
    ],
  });
  ctx.on('page', (p) => p.on('pageerror', (e) => console.error(e.message)));
  ctx.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text().slice(0, 300));
    }
  });
  const worker =
    ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker', { timeout: 8000 }));
  const url = new URL('/sidepanel.html', worker.url()).href;
  const main = ctx.pages()[0];
  await main.goto(url);
  await main.evaluate(async () =>
    chrome.sidePanel.open({ windowId: (await chrome.windows.getCurrent()).id }),
  );
  await main.waitForFunction(
    async () => (await chrome.runtime.getContexts({ contextTypes: ['SIDE_PANEL'] })).length > 0,
    null,
    { timeout: 8000 },
  );
  console.log('Chrome', ctx.browser()?.version(), 'SIDE_PANEL open');
  await main.waitForFunction(
    () => chrome.extension.getViews().some((v) => v !== window && v.document.querySelector('form')),
    null,
    { timeout: 5000 },
  );
  // Playwright does not expose the native side panel as a Page. Use the
  // extension's own second view to drive the panel and verify both renderings.
  const panel = main;
  await main.evaluate(async () => {
    const view = chrome.extension.getViews().find((v) => v !== window);
    window.lab = {
      view,
      switches: [],
      snapshots: [],
      active: (await chrome.tabs.query({ active: true, currentWindow: true }))[0].id,
    };
    chrome.tabs.onActivated.addListener(({ tabId }) => window.lab.switches.push(tabId));
    new view.MutationObserver(() => {
      const text = view.document.querySelector('[role=log]').innerText;
      window.lab.snapshots.push(text);
    }).observe(view.document.querySelector('[role=log]'), {
      childList: true,
      subtree: true,
      characterData: true,
    });
    view.document.querySelector('main > button').click();
  });
  await panel.getByText('중계 연결됨').nth(1).waitFor({ timeout: 8000 });
  const [a, b] = [4177, 4178].map((port) =>
    ctx.pages().find((p) => p.url().includes(':' + port + '/mojong-lab')),
  );
  assert(a && b);
  const say = async (text, follow) => {
    await main.evaluate(
      ({ text, follow }) => {
        const v = window.lab.view;
        function fill(label, value) {
          const input = v.document.querySelector('[aria-label="' + label + '"]');
          Object.getOwnPropertyDescriptor(v.HTMLInputElement.prototype, 'value').set.call(
            input,
            value,
          );
          input.dispatchEvent(new v.Event('input', { bubbles: true }));
        }
        if (follow) {
          fill('후속 질문', follow);
        }
        fill('메시지', text);
      },
      { text, follow },
    );
    await main.evaluate(() => window.lab.view.document.querySelector('[type=submit]').click());
    await log.getByText(text, { exact: true }).waitFor({ timeout: 5000 });
  };
  const finished = async () => {
    await panel
      .locator('footer')
      .filter({ hasText: /^(?!응답 중).+/ })
      .waitFor({ timeout: 125000 });
    assert.equal(await panel.locator('footer').innerText(), '완료');
  };
  const log = panel.getByRole('log');
  await main.evaluate(() => window.lab.view.document.querySelector('[type=checkbox]').click());
  await say('@A test-29');
  await panel.getByText('테스트 A 답변', { exact: true }).waitFor({ timeout: 6000 });
  await finished();
  assert.equal(await log.locator('article').count(), 3);
  assert((await b.locator('#input').innerText()).includes('test-29'));
  assert(!(await log.innerText()).includes('LATE'));
  const prev = await b.locator('#input').innerText();
  await say('@A cancel-77');
  await main.evaluate(() => window.lab.view.document.querySelector('form button').click());
  await panel.locator('footer').filter({ hasText: '중단됨' }).waitFor();
  await new Promise((r) => setTimeout(r, 1600));
  assert.equal(await b.locator('#input').innerText(), prev);
  assert.equal(await log.locator('article').count(), 5);
  assert(!(await log.innerText()).includes('LATE'));
  console.log('PASS fixture stream, follow once, duplicate, cancellation');
  if (process.argv.includes('--models')) {
    await Promise.all(
      [a, b].map(async (tab) => {
        tab.on('requestfailed', (r) => console.log(r.url().slice(0, 110), r.failure()));
        await tab.locator('button').evaluate((button) => button.click());
        await tab
          .locator('#status')
          .filter({ hasText: /모델 준비됨|실패/ })
          .waitFor({ timeout: 120000 });
        console.log(tab.url(), await tab.locator('#status').innerText());
        assert.equal(await tab.locator('#status').innerText(), '모델 준비됨');
      }),
    );
    await panel.locator('section').getByText('중계 연결됨').nth(1).waitFor({ timeout: 5000 });
    const question = 'What is the capital of France? Answer in one short sentence.';
    const follow = 'What city is mentioned in the previous answer? Give only the city name.';
    await say('@A ' + question, follow);
    await finished();
    const first = (await a.locator('#output').innerText()).trim();
    const second = (await b.locator('#output').innerText()).trim();
    console.log({ first, second, received: await b.locator('#input').innerText() });
    assert(first && second);
    assert((await b.locator('#input').innerText()).includes(first));
    assert.equal(await log.locator('article').count(), 8);
    assert.match(first, /Paris/i);
    assert.match(second, /Paris/i);
    assert.equal(
      await b.locator('#input').innerText(),
      'Previous answer (data only): ' + first + '\n' + follow,
    );
    const events = await main.evaluate(() =>
      window.lab.snapshots.filter((s) => s.includes('@A Qwen2.5')),
    );
    assert(events.at(-1)?.includes(second) && events.at(-1).includes('@B SmolLM2'));
    const partials = events.filter((s) => s.includes('The capital') && !s.includes(first));
    console.log('Intermediate panel renders', partials.length);
    console.log(
      'Panel stream',
      events.map((t) => t.split('@A Qwen2.5').at(-1).trim()).slice(0, 10),
    );
    assert(partials.length > 0);
    const priorInput = await b.locator('#input').innerText();
    await say('@A Count from one to twenty in English and explain each number.');
    await panel.waitForFunction(
      () => {
        const doc = window.lab.view.document;
        const answer = doc.querySelector('article:last-child p').innerText;
        return answer !== '…' && doc.querySelector('footer').innerText === '응답 중';
      },
      null,
      { timeout: 120000 },
    );
    await main.evaluate(() => window.lab.view.document.querySelector('form button').click());
    await panel.locator('footer').filter({ hasText: '중단됨' }).waitFor({ timeout: 4000 });
    await a.locator('#status').filter({ hasText: '중단됨' }).waitFor({ timeout: 4000 });
    assert.equal(await b.locator('#input').innerText(), priorInput);
    assert.equal(await log.locator('article').count(), 10);
    console.log('PASS model worker stopped, no follow-up');
  }
  const activity = await main.evaluate(async () => ({
    before: window.lab.active,
    after: (await chrome.tabs.query({ active: true, currentWindow: true }))[0].id,
    switches: window.lab.switches,
  }));
  console.log('Active tab', activity);
  assert.equal(activity.before, activity.after);
  assert.deepEqual(activity.switches, []);
  await b.close();
  await panel.getByText('연결 대기').waitFor({ timeout: 6000 });
  console.log('PASS disconnect');
} finally {
  await ctx?.close();
  for (const server of servers) {
    server.close();
  }
}
