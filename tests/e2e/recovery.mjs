import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const extension = resolve('.output/chrome-mv3-guest');
const context = await chromium.launchPersistentContext('', {
  headless: false,
  ignoreDefaultArgs: [
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
  executablePath: process.env.CHROME_BIN || chromium.executablePath(),
  args: [
    '--host-resolver-rules=MAP * ~NOTFOUND',
    `--disable-extensions-except=${extension}`,
    `--load-extension=${extension}`,
  ],
});
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const panel = context.pages()[0];
  panel.setDefaultTimeout(8500);
  await panel.goto(new URL('/sidepanel.html', worker.url()).href);
  const opened = context.waitForEvent('page');
  await panel.evaluate(() => chrome.tabs.create({ active: false, url: 'about:blank' }));
  const page = await opened;
  await page.route('https://gemini.google.com/app', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<main></main><div class="ql-editor" contenteditable="true"></div><button aria-label="보내기">Send</button>
    <script>
    const editor=document.querySelector('.ql-editor');
    document.querySelector('button').onclick=()=>{
      history.replaceState({},'', '/app/example');
      const log=document.querySelector('main');
      const user=document.createElement('user-query');
      user.textContent=editor.innerText;
      editor.replaceChildren();
      const response=document.createElement('model-response');
      log.append(user,response);
      response.innerHTML='<message-content><div class="markdown">partial<button aria-label="복사">Copy</button></div></message-content>';
    };
    </script>`,
    }),
  );
  await page.goto('https://gemini.google.com/app');
  await panel.evaluate(async () =>
    chrome.tabs.update((await chrome.tabs.getCurrent()).id, { active: true }),
  );
  const send = async (text) => {
    await panel.getByLabel('메시지', { exact: true }).fill('@Gemini ' + text);
    await panel.getByRole('button', { name: '보내기', exact: true }).click();
    await panel
      .getByText(/partial/)
      .last()
      .waitFor();
  };
  const cdp = await context.newCDPSession(panel);
  const statuses = [];
  cdp.on('ServiceWorker.workerVersionUpdated', ({ versions }) => {
    for (const v of versions) if (v.scriptURL === worker.url()) statuses.push(v.runningStatus);
  });
  await cdp.send('ServiceWorker.enable');
  async function restart() {
    statuses.length = 0;
    await cdp.send('ServiceWorker.stopAllWorkers');
    await panel.reload();

    assert(statuses.includes('stopped'));
  }
  await send('68-9');
  assert.equal(await panel.evaluate(async () => (await chrome.tabs.getCurrent()).active), true);
  await page.locator('model-response').evaluate((node) => {
    node.querySelector('.markdown').textContent = '59';
    node.insertAdjacentHTML(
      'beforeend',
      '<message-actions hidden><copy-button><button aria-label="복사">copy</button></copy-button></message-actions>',
    );
  });
  await panel.getByText('완료', { exact: true }).waitFor();
  await panel.getByText('59', { exact: true }).waitFor();
  console.log('PASS inactive completion');
  await restart();
  await panel.getByText('59', { exact: true }).waitFor();
  console.log('PASS restored history');
  await send('second');
  await restart();
  await panel.getByText(/partial.*연결이 끊겨/s).waitFor();
  assert.equal(await page.locator('user-query').count(), 2);
  console.log('PASS reconnect and interrupted request without replay');
} finally {
  await context.close();
}
