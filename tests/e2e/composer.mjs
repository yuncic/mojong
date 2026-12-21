import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

// No requests leave the isolated browser. Exercise the guest build's real match pattern.
const extension = resolve('.output/chrome-mv3-guest');
const ctx = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROME_BIN || chromium.executablePath(),
  headless: false,
  args: [
    '--host-resolver-rules=MAP * ~NOTFOUND',
    `--disable-extensions-except=${extension}`,
    `--load-extension=${extension}`,
  ],
});
try {
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const panel = ctx.pages()[0];
  await panel.goto(new URL('/sidepanel.html', worker.url()).href);
  const opened = ctx.waitForEvent('page', { timeout: 5000 });
  await panel.getByRole('button', { name: '전체 화면 창 열기' }).click();
  const full = await opened;
  await full.waitForURL(new URL('/chat.html', worker.url()).href, { timeout: 5000 });
  await full.getByRole('heading', { name: '무슨 이야기를 나눠볼까?' }).waitFor({ timeout: 5000 });
  const garden = full.getByRole('group', { name: '모종 화단' });
  assert.equal(await panel.getByRole('group', { name: '모종 화단' }).count(), 1);
  await garden.getByRole('button', { name: 'Claude 탭 열기' }).waitFor({ timeout: 4000 });
  const fixtures = [
    [
      'https://gemini.google.com/app',
      '<div contenteditable="true" class="ql-editor"></div>',
      'Gemini',
    ],
    [
      'https://claude.ai/new',
      '<div contenteditable="true" data-testid="chat-input"></div>',
      'Claude',
    ],
    ['https://chatgpt.com/', '<textarea id="prompt-textarea"></textarea>', 'ChatGPT'],
  ];
  assert.equal(await full.getByText(/피클|Muse/).count(), 0);
  const tabs = [];
  await ctx.route('**/*', (r) => r.abort());
  for (const [url, body, name] of fixtures) {
    await ctx.route(url, (r) => r.fulfill({ contentType: 'text/html', body }));
    const openedTab = ctx.waitForEvent('page', { timeout: 5000 });
    await garden.getByRole('button', { name: name + ' 탭 열기' }).click();
    const tab = await openedTab;
    // Chrome can start tabs.create navigation before Playwright attaches its routes.
    await tab.goto(url);
    tabs.push(tab);
    await garden
      .getByRole('button', { name: new RegExp(name + '.*캐릭터 변경') })
      .waitFor({ timeout: 5000 });
    assert.equal(tab.url(), url);
    assert.equal(await garden.locator('[data-talking]').count(), tabs.length);
    await full.waitForFunction(() => document.visibilityState === 'visible', null, {
      timeout: 3000,
    });
  }
  const count = ctx.pages().length;
  await garden.getByRole('button', { name: 'Claude 탭 보기' }).click();
  await tabs[1].waitForFunction(() => document.visibilityState === 'visible', null, {
    timeout: 4000,
  });
  assert.equal(ctx.pages().length, count);
  await full.bringToFront();
  await full.getByRole('button', { name: /@Claude/ }).click();
  assert.equal(await full.getByLabel('메시지', { exact: true }).inputValue(), '@Claude ');
  for (const tab of tabs) await tab.close();
  await garden.getByRole('button', { name: 'Claude 탭 열기' }).waitFor({ timeout: 4000 });
  console.log('PASS garden join, mention, disconnect and shared panel');

  for (const [url, , name] of fixtures) {
    if (name === 'Claude') continue;
    const page = await ctx.newPage();
    await page.goto(url);
    const editor = page.locator('textarea, .ql-editor');
    await editor.fill('내 초안');
    const blocked = full.getByRole('button', { name: '@' + name + ' 작성 중인 메시지 있음' });
    await blocked.waitFor({ timeout: 4000 });
    await full.bringToFront();
    assert.equal(await editor.evaluate((node) => node.value ?? node.innerText), '내 초안');
    await editor.evaluate((node) => {
      if (node instanceof HTMLTextAreaElement) node.value = '';
      else node.replaceChildren();
    });
    await full
      .getByRole('button', { name: '@' + name + ' 중계 연결됨' })
      .waitFor({ timeout: 4000 });
    await page.close();
  }
  console.log('PASS draft protection and silent editor clear');
  for (const manual of [false, true]) {
    const page = await ctx.newPage();
    await page.route('**/*', (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `
   <main></main>
   <form data-chatgpt-composer>
    <div id="prompt-textarea" class="ProseMirror" contenteditable="true"><p></p></div>
    <button type="button">Mic</button>
    <svg role="button" width="20" height="20"></svg>
    <svg role="button" aria-label="Send" width="20" height="20"></svg>
    <button type="submit" aria-label="${manual ? '수동 제출' : '프롬프트 보내기'}" disabled>Go</button>
   </form>
   <script>
   const editor=document.querySelector('#prompt-textarea');
   const button=document.querySelector('[type=submit]');
   const log=document.querySelector('main');
   let count=0;
   editor.oninput=()=>{
     if(count===1){
       const old=log.querySelector('[data-chatgpt-assistant-response]');
       old.replaceWith(old.cloneNode(true));
     }
     setTimeout(()=>{button.disabled=!editor.querySelector('p')?.innerText},180);
   };
   document.querySelector('form').onsubmit=e=>{
     e.preventDefault();
     document.title=String(++count);
     button.disabled=true;
     if(count===1){
       history.pushState({},'', '/c/test');
       document.body.setAttribute('aria-label','대화');
     }
     const q=document.createElement('div');
     q.className='bg-user-message';
     const body=document.createElement('div');
     body.className='whitespace-pre-wrap';
     body.textContent=editor.innerText;
     q.append(body);
     log.append(q);
     editor.innerHTML='<p class="placeholder"><span class="ProseMirror-widget" contenteditable="false" aria-hidden="true"><span>추천 질문</span></span><br></p>';
     const answer=document.createElement('div');
     const block=document.createElement('div');
     block.setAttribute('data-chatgpt-assistant-response','');
     block.setAttribute('data-content-search-unit-key','test:'+count+':assistant');
     const heading=document.createElement('h4');
     heading.textContent='ChatGPT 답변:';
     block.append(heading,answer);
     answer.innerText='partial';
     log.append(block);
     setTimeout(()=>{
       answer.innerText='completed';
       log.insertAdjacentHTML('beforeend','<button aria-label="복사">Copy</button>');
     },650);
   }
   </script>`,
      }),
    );
    await page.goto('https://chatgpt.com/?model=auto');
    await panel.getByText('중계 연결됨').waitFor({ timeout: 6000 });
    if (!manual) await full.getByLabel('메시지', { exact: true }).fill('@A draft');
    await panel.getByLabel('메시지', { exact: true }).fill('@A test ' + manual);
    await panel.getByRole('button', { name: '보내기', exact: true }).click();
    if (!manual) await garden.locator('[data-talking=true]').waitFor({ timeout: 4000 });
    if (manual) {
      await panel.getByText(/전송 확인 중/).waitFor({ timeout: 8000 });
      await page.locator('button[type=submit]').click();
    }
    await panel
      .locator('footer')
      .filter({ hasText: '완료' })
      .waitFor({ timeout: 6000 })
      .catch(async (error) => {
        console.log(
          manual,
          await page.title(),
          await page.locator('body').innerText(),
          await panel.locator('main').innerText(),
        );
        throw error;
      });
    assert.equal(await panel.locator('article p').last().innerText(), 'completed');
    assert.equal(await page.title(), '1');
    console.log('PASS', manual ? 'manual submit' : 'delayed send button');
    if (!manual) {
      const placeholder = page.locator('p.placeholder');
      await placeholder.evaluate((p) => p.append('내 초안'));
      await panel.getByText('작성 중인 메시지 있음').waitFor({ timeout: 3000 });
      await placeholder.evaluate((p) => p.lastChild.remove());
      await panel.getByText('중계 연결됨').waitFor({ timeout: 3000 });
      assert.equal(await placeholder.innerText().then((s) => s.trim()), '추천 질문');
      await full
        .locator('article p')
        .nth(1)
        .filter({ hasText: 'completed' })
        .waitFor({ timeout: 5000 });
      assert.equal(await full.getByLabel('메시지', { exact: true }).inputValue(), '@A draft');
      await full.getByLabel('메시지', { exact: true }).fill('@A 두 번째 질문');
      await full.getByRole('button', { name: '보내기', exact: true }).click();
      await panel
        .locator('article p')
        .nth(3)
        .filter({ hasText: 'completed' })
        .waitFor({ timeout: 6000 });
      assert.equal(await page.title(), '2');
      await full.close();
      console.log('PASS shared conversation, independent drafts and full tab submit');
      assert.equal(await page.locator('.bg-user-message').last().innerText(), '두 번째 질문');
      await panel.getByText('중계 연결됨').waitFor({ timeout: 3000 });
      await panel.getByLabel('메시지', { exact: true }).fill('@A 세 번째 질문');
      await panel.getByRole('button', { name: '보내기', exact: true }).click();
      await panel
        .locator('article p')
        .nth(5)
        .filter({ hasText: 'completed' })
        .waitFor({ timeout: 6000 });
      assert.equal(await page.title(), '3');
      await panel.getByText('중계 연결됨').waitFor({ timeout: 3000 });
      console.log('PASS three turns with suggestions and real draft protection');
      console.log(
        'PASS second submit after composer moves inside conversation and answer remounts',
      );
    }
    await page.close();
    await panel.getByRole('button', { name: 'ChatGPT 탭 열기' }).waitFor({ timeout: 5000 });
  }
} finally {
  await ctx.close();
}
