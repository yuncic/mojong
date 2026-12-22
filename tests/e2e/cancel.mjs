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
  const failures = [];
  for (const phase of ['oversized', 'manual', 'timeout', 'clicked', 'posted']) {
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
          if ('${phase}' === 'manual') {
            showQuestion();
            log.insertAdjacentHTML('beforeend','<div data-message-author-role="assistant">manual answer</div>');
            return;
          }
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
          if ('${phase}' === 'oversized') {
            showQuestion();
            log.insertAdjacentHTML('beforeend','<div data-message-author-role="assistant">'+'x'.repeat(100001)+'</div><button aria-label="복사">copy</button>');
          }
          if(['posted','manual'].includes('${phase}')){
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
    try {
      if (phase === 'oversized') {
        await room.locator('article p').last().filter({ hasText: '100,000자' }).waitFor();
      } else {
        if (phase === 'posted') await room.getByText('partial', { exact: true }).waitFor();
        await room.getByRole('button', { name: '전체 중단' }).click();
        if (phase === 'clicked') {
          await room.getByText('중단 확인 중').waitFor();
          await page.evaluate(() => {
            window.showQuestion();
            window.showStop();
          });
        }
        if (phase === 'timeout') {
          await room.getByText('중단 확인 중').waitFor();
          await room.getByText('중단 확인 중').waitFor({ state: 'hidden', timeout: 35000 });
        } else {
          await page.waitForFunction(() => document.title === 'stopped');
        }
      }
      if (phase === 'manual') {
        await room.getByText('새 채팅 필요').waitFor({ timeout: 3000 });
        assert.equal(await room.getByText('manual answer').count(), 0);
        console.log('PASS manual turn excluded');
        continue;
      }
      await room.getByText('중계 연결됨').waitFor();
      await send();
      await room.locator('article p').last().filter({ hasText: /^43$/ }).waitFor();
      assert.equal(await page.title(), 'second');
      assert.equal(await room.getByText('late').count(), 0);
      console.log('PASS', phase, 'cancel and repeat prompt in same tab');
    } catch (error) {
      const state = (await room.locator('body').innerText()).slice(-180);
      console.log('FAIL', phase, state);
      failures.push(error);
    } finally {
      await page.close();
      await room.getByRole('button', { name: 'ChatGPT 탭 열기' }).waitFor();
    }
  }
  if (failures.length) throw new AggregateError(failures);
} finally {
  await context.close();
}
