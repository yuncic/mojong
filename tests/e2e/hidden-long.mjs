import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { registerHooks } from 'node:module';

// Playwright 1.66은 선택하지 않은 탭에도 포커스를 강제한다.
// 이 테스트 프로세스에서만 포커스 에뮬레이션을 꺼서 Chrome의 실제 가시성을 사용한다.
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

const services = [
  {
    url: 'https://chatgpt.com/',
    editor: '<textarea id="prompt-textarea"></textarea>',
    markup:
      '<div data-message-author-role="user">test</div><div data-message-author-role="assistant" id="answer"></div><button aria-label="복사" id="copy">copy</button>',
  },
  {
    url: 'https://claude.ai/new',
    editor: '<div contenteditable="true" data-testid="chat-input"></div>',
    markup:
      '<article><div data-testid="user-message"><p>test</p></div></article><article><div data-testid="assistant-message"><div class="standard-markdown" id="answer"></div><div data-testid="message-actions"><button aria-label="Good response">Good</button></div></div></article>',
  },
  {
    url: 'https://gemini.google.com/app',
    editor: '<div class="ql-editor" contenteditable="true"></div>',
    markup:
      '<user-query>test</user-query><model-response><message-content><div class="markdown" id="answer"></div></message-content><message-actions><copy-button><button>copy</button></copy-button></message-actions></model-response>',
  },
];
try {
  await context.route('https://**/*', (route) => route.abort());
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const panel = context.pages()[0];
  panel.setDefaultTimeout(12000);
  await panel.goto(new URL('/chat.html', worker.url()).href);
  const tabs = [];
  const partial = '응답'.repeat(3000);
  const final = partial + '끝'.repeat(3000);
  for (const service of services) {
    const tab = await context.newPage();
    tabs.push(tab);
    await tab.route(service.url, (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<style>#copy{display:none}</style><form>${service.editor}<button aria-label="Send">Send</button></form><main></main>
      <script>
      document.querySelector('form').onsubmit=event=>{
        event.preventDefault();
        window.wasVisible=!document.hidden;
        document.addEventListener('visibilitychange',()=>{if(!document.hidden)window.wasVisible=true});
        const input=document.querySelector('textarea,[contenteditable]');
        input.value='';
        input.replaceChildren();
        document.querySelector('main').innerHTML=${JSON.stringify(service.markup)}+'<button aria-label="Stop">Stop</button>';
        document.querySelector('#answer').textContent='응답'.repeat(3000);
      }
      </script>`,
      }),
    );
    await tab.goto(service.url);
  }
  await panel.bringToFront();
  await panel.getByText('중계 연결됨').nth(2).waitFor();
  for (const tab of tabs) assert.equal(await tab.evaluate(() => document.hidden), true);
  await panel.getByLabel('메시지', { exact: true }).fill('test');
  await panel.getByRole('button', { name: '보내기', exact: true }).click();
  const answers = panel.locator('article p');
  await answers.filter({ hasText: '응답응답' }).nth(2).waitFor();
  await panel.waitForTimeout(4300);
  assert.equal(await panel.getByRole('button', { name: /@.+ 응답 중/ }).count(), 3);
  for (const tab of tabs) {
    await tab.evaluate(() => {
      document.querySelector('[aria-label="Stop"]').remove();
      document.querySelector('#answer').textContent += '끝'.repeat(3000);
    });
  }
  await answers.filter({ hasText: '끝끝' }).nth(2).waitFor();
  // CSSOM 변경은 DOM 변이를 발생시키지 않는다.
  await tabs[0].evaluate(() => (document.styleSheets[0].cssRules[0].style.display = 'block'));
  await tabs[1].evaluate(() => {
    document.querySelector('#answer').textContent += '추가';
  });
  await panel.getByText('완료', { exact: true }).waitFor();
  assert.deepEqual((await answers.allTextContents()).slice(-3), [final, final, final + '추가']);
  for (const tab of tabs) assert.equal(await tab.evaluate(() => window.wasVisible), false);
  console.log(
    'PASS hidden ChatGPT, Gemini, Claude: long answers, pause, CSS-only change and late text',
  );
} finally {
  await context.close();
}
