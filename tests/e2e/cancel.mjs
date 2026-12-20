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
try {
  await context.route('https://**/*', (route) => route.abort());
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const room = context.pages()[0];
  room.setDefaultTimeout(7000);
  await room.goto(new URL('/sidepanel.html', worker.url()).href);
  await room.getByText('새 채팅만 연결할 수 있어요').waitFor();
  const input = room.getByLabel('메시지', { exact: true });
  const send = async () => {
    await input.fill('@ChatGPT 19+24');
    await room.getByRole('button', { name: '보내기', exact: true }).click();
  };
  for (const phase of ['clicked', 'posted']) {
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    await page.route('https://chatgpt.com/', (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<main></main><form><textarea id="prompt-textarea"></textarea>
      <button data-testid="send-button">Send</button></form>
      <script>
      const editor = document.querySelector('textarea');
      const log = document.querySelector('main');
      let count = 0;
      function showQuestion(){
        log.insertAdjacentHTML('beforeend','<div data-message-author-role="user">19+24</div>');
      }
      function showStop(){
        const stop = document.createElement('button');
        stop.dataset.testid='stop-button';
        stop.textContent='Stop';
        stop.onclick=()=>{
          document.title='stopped';
          stop.remove();
          history.pushState({}, '', '/c/example');
          const answer = log.querySelector('[data-message-author-role=assistant]');
          if(answer) setTimeout(()=>answer.textContent='late',100);
        };
        document.body.append(stop);
      }
      document.querySelector('form').onsubmit=e=>{
        e.preventDefault();
        if(editor.value!=='19+24') throw new Error('unexpected prompt');
        editor.value='';
        if(++count===1){
          document.title='clicked';
          if('${phase}'==='posted'){
            showQuestion();
            log.insertAdjacentHTML('beforeend','<div data-message-author-role="assistant">partial</div>');
            showStop();
          }
        }else{
          log.replaceChildren(...Array.from(log.children, node => node.cloneNode(true)));
          showQuestion();
          log.insertAdjacentHTML('beforeend','<div data-message-author-role="assistant">43</div><button aria-label="복사">copy</button>');
          document.title='second';
        }
      };
      </script>`,
      }),
    );
    await page.goto('https://chatgpt.com/');
    await room.getByText('중계 연결됨').waitFor();
    await send();
    await page.waitForFunction(() => document.title === 'clicked');
    if (phase === 'posted') await room.getByText('partial').waitFor();
    await room.getByRole('button', { name: '전체 중단' }).click();
    if (phase === 'clicked') {
      await room.getByText('중단 확인 중').waitFor();
      await page.evaluate(() => {
        window.showQuestion();
        window.showStop();
      });
    }
    await page.waitForFunction(() => document.title === 'stopped');
    await room.getByText('중계 연결됨').waitFor();
    await send();
    await room.locator('article p').last().filter({ hasText: /^43$/ }).waitFor();
    assert.equal(await page.title(), 'second');
    assert.equal(await room.getByText('late').count(), 0);
    console.log('PASS', phase, 'cancel and repeat prompt in same tab');
    await page.close();
    await room.getByRole('button', { name: 'ChatGPT 탭 열기' }).waitFor();
  }
} finally {
  await context.close();
}
