import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const extension = resolve('.output/chrome-mv3-guest');
const context = await chromium.launchPersistentContext('', {
  headless: false,
  executablePath: process.env.CHROME_BIN || chromium.executablePath(),
  args: [
    '--host-resolver-rules=MAP * ~NOTFOUND',
    `--disable-extensions-except=${extension}`,
    `--load-extension=${extension}`,
  ],
});
const fixtures = [
  [
    'https://chatgpt.com/',
    '<textarea id="prompt-textarea"></textarea>',
    '<div role="alert">The message you submitted was too long</div>',
  ],
  [
    'https://gemini.google.com/app',
    '<div class="ql-editor" contenteditable="true"></div>',
    '<mat-snack-bar-container>사용량 한도에 도달했습니다</mat-snack-bar-container>',
  ],
  [
    'https://claude.ai/new',
    '<div data-testid="chat-input" contenteditable="true"></div>',
    '<div data-testid="error-message">Your message will exceed the length limit for this chat</div>',
  ],
];

try {
  await context.route('https://**/*', (route) => route.abort());
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const room = context.pages()[0];
  room.setDefaultTimeout(8000);
  await room.goto(new URL('/sidepanel.html', worker.url()).href);
  for (const [url, editor, alert] of fixtures) {
    const tab = await context.newPage();
    await tab.route(url, (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<div role="alert">Session expired</div><form>${editor}<button aria-label="Send">Send</button></form>
      <script>document.querySelector('form').onsubmit = event => {
        event.preventDefault();
        document.body.insertAdjacentHTML('beforeend', '${alert.replace('</', ' PRIVATE_123</')}');
      }</script>`,
      }),
    );
    await tab.goto(url);
  }
  await room.bringToFront();
  await room.getByText('중계 연결됨').nth(2).waitFor();
  const input = room.getByLabel('메시지', { exact: true });
  await input.fill('network error 설명해 줘');
  await room.getByRole('button', { name: '보내기', exact: true }).click();
  for (const [name, reason] of [
    ['ChatGPT', '입력 길이'],
    ['Gemini', '사용량 제한'],
    ['Claude', '대화 길이'],
  ]) {
    await room
      .locator('article')
      .filter({ hasText: `@${name}` })
      .locator('p')
      .filter({ hasText: reason })
      .waitFor();
    console.log('PASS', name, reason);
  }
  assert.doesNotMatch(await room.locator('body').innerText(), /PRIVATE_123|로그인이 필요/);
} finally {
  await context.close();
}
