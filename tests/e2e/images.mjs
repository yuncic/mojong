import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const directory = await mkdtemp(resolve(tmpdir(), 'mojong-drop-'));
const extension = resolve(directory, 'extension');
await cp(resolve('.output/chrome-mv3-guest'), extension, { recursive: true });
// Playwright keeps attached targets visible. Simulate hidden documents only in the
// test copy of the content script and only on the local fixture pages below.
const content = resolve(extension, 'content-scripts/lab.js');
await writeFile(
  content,
  `Object.defineProperty(document,'hidden',{get:()=>document.body?.hasAttribute('data-test-hidden')});\n` +
    (await readFile(content, 'utf8')),
);
const context = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROME_BIN || chromium.executablePath(),
  headless: process.env.HEADLESS === '1',
  args: [
    '--host-resolver-rules=MAP * ~NOTFOUND',
    '--disable-extensions-except=' + extension,
    '--load-extension=' + extension,
  ],
});
context.setDefaultTimeout(8000);
const services = [
  ['https://chatgpt.com/', '<textarea id="prompt-textarea"></textarea>'],
  ['https://gemini.google.com/app', '<div class="ql-editor" contenteditable="true"></div>'],
  [
    'https://claude.ai/new',
    '<div data-testid="chat-input" contenteditable="true"></div><input data-testid="file-upload" type="file">',
  ],
];

async function createTab([url, editor]) {
  const tab = await context.newPage();
  await tab.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `
    <form>${editor}<button aria-label="Send">Send</button></form>
    <script>
      const form=document.querySelector('form');
      window.received=[];
      window.questions=[];
      const input=form.querySelector('input[type=file]');
      if(input) input.onchange=()=>attach(input.files[0]);
      else form.onpaste=event=>{
        event.preventDefault();
        attach(event.clipboardData.files[0]);
      };
      function attach(file){
        received.push([file.type,file.size]);
        if(window.ignorePaste)return;
        const img=new Image();
        img.src=URL.createObjectURL(file);
        // The paste failed. An unrelated icon appeared while the upload was pending.
        const icon=new Image();
        icon.src=document.createElement('canvas').toDataURL();
        form.append(icon);
        window.finishAttachment=()=>{
          icon.remove();
          if(input){
            const card=document.createElement('div');
            card.dataset.testid='file-thumbnail';
            img.alt=file.name;
            card.append(img);
            form.append(card);
          }else if(form.querySelector('.ql-editor')){
            const card=document.createElement('uploader-file-preview');
            card.innerHTML='<gem-media-attachment></gem-media-attachment>';
            card.append(img);
            form.append(card);
          }else{
            img.alt=file.name.split('.')[0]+'.webp';
            form.append(img);
          }
        };
        form.setAttribute('aria-busy','true');
      };
      form.onsubmit=event=>{
        event.preventDefault();
        const editor=form.firstElementChild;
        questions.push([editor.value || editor.innerText, form.getAttribute('aria-busy')]);
      };
    </script>`,
    }),
  );
  await tab.goto(url);
  return tab;
}

async function pasteImage(input) {
  return input.evaluate(async (el) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2f7049';
    ctx.fillRect(10, 10, 100, 100);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve));
    const data = new DataTransfer();
    data.items.add(new File([blob], 'private-name.png', { type: 'image/png' }));
    el.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    );
    return blob.size;
  });
}

const screenshot = resolve(directory, 'square.png');
try {
  const source = await context.newPage();
  await source.setViewportSize({ width: 420, height: 360 });
  await source.setContent(
    '<body style="display:grid;place-items:center;margin:0;height:100vh"><div style="width:220px;height:220px;background:#165bf1"></div></body>',
  );
  const png = await source.screenshot({ path: screenshot });
  await source.close();
  await context.route('https://**/*', (route) => route.abort());
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const pages = context.pages();
  const panel = pages[0];
  await panel.goto(new URL('/sidepanel.html', worker.url()).href);
  const full = await context.newPage();
  await full.goto(new URL('/chat.html', worker.url()).href);
  const tabs = [];
  for (const service of services) tabs.push(await createTab(service));
  const input = panel.getByLabel('메시지', { exact: true });
  const preview = panel.getByAltText('첨부 이미지 미리보기');
  const counts = () => Promise.all(tabs.map((tab) => tab.evaluate(() => received.length)));
  await panel.bringToFront();
  await panel.getByRole('button', { name: 'Claude 탭 보기' }).first().waitFor();
  await input.fill('무슨 색이야?');
  await pasteImage(input);
  await preview.waitFor();
  await panel.getByLabel('첨부 파일 제거').click();
  assert.equal(await preview.count(), 0);
  const zone = panel.getByText('파일을 여기에 놓아주세요');
  const log = panel.getByRole('log');
  const drag = await panel.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['test'], 'bad.exe', { type: 'application/octet-stream' }));
    return transfer;
  });
  await log.dispatchEvent('dragover', { dataTransfer: drag });
  await zone.waitFor();
  await log.dispatchEvent('dragleave', { dataTransfer: drag });
  await zone.waitFor({ state: 'hidden' });
  await log.dispatchEvent('drop', { dataTransfer: drag });
  await panel.getByRole('alert').waitFor();
  assert.equal(await preview.count(), 0);
  const size = png.length;
  await log.drop({ files: screenshot });
  await preview.waitFor();
  await panel.getByText('square.png', { exact: true }).waitFor();
  const confirm = async (accept) => {
    const dialog = panel.waitForEvent('dialog');
    const key = input.press('Enter');
    const prompt = await dialog;
    assert.match(prompt.message(), /ChatGPT, Gemini, Claude/);
    if (accept) await prompt.accept();
    else await prompt.dismiss();
    await key;
  };
  await confirm(false);
  assert.deepEqual(await counts(), [0, 0, 0]);
  assert.equal(await input.inputValue(), '무슨 색이야?');
  assert.equal(await preview.count(), 1);
  // Claude mounts the uploader beside the form. A different uploader comes first.
  await tabs[2].evaluate(() => {
    const form = document.querySelector('form');
    const upload = form.querySelector('input[type=file]');
    const container = document.createElement('div');
    container.innerHTML = '<div data-testid="notice-region-slot-shift"><span></span></div>';
    form.before(container);
    container.append(form);
    container.querySelector('span').append(upload);
    const unrelated = upload.cloneNode();
    unrelated.hidden = true;
    unrelated.id = 'unrelated';
    container.before(unrelated);
  });
  await confirm(true);
  await panel.waitForTimeout(900);
  assert.equal(await tabs[2].locator('#unrelated').evaluate((el) => el.files.length), 0);
  for (const tab of tabs) {
    await tab.waitForFunction(() => received.length === 1);
    assert.deepEqual(await tab.evaluate(() => received), [['image/png', size]]);
  }
  await panel.waitForTimeout(900);
  for (const tab of tabs) {
    assert.deepEqual(await tab.evaluate(() => questions), []);
    await tab.locator('form').evaluate((el) => el.setAttribute('aria-busy', 'false'));
  }
  await panel.waitForTimeout(2200);
  for (const tab of tabs) {
    assert.deepEqual(await tab.evaluate(() => questions), [], tab.url());
    assert.equal(
      await tab.locator('form > :first-child').evaluate((el) => el.value ?? el.innerText),
      '',
    );
    await tab.evaluate(() => window.finishAttachment());
  }
  console.log('PASS unrelated preview cannot release the question on any service');
  for (const tab of tabs) {
    await tab.waitForFunction(() => questions.length > 0);
    assert.deepEqual(await tab.evaluate(() => questions), [['무슨 색이야?', 'false']]);
  }
  await panel.waitForTimeout(250);
  const history = await worker.evaluate(async () =>
    JSON.stringify(await chrome.storage.session.get('chat.history')),
  );
  assert(history.includes('[이미지]'));
  assert(history.includes('무슨 색이야?'));
  assert.doesNotMatch(history, /private-name\.png|square\.png|base64|iVBOR/);
  console.log('PASS preview, cancel, confirm, three recipients, upload gating, history');
  for (const tab of tabs) await tab.close();
  tabs.length = 0;
  await full.getByRole('button', { name: 'Claude 탭 열기' }).first().waitFor();
  for (const service of services) tabs.push(await createTab(service));
  await full.bringToFront();
  await full.getByRole('button', { name: 'Claude 탭 보기' }).first().waitFor();
  const fullInput = full.getByLabel('메시지', { exact: true });
  await fullInput.fill('@Gemini 색상');
  await tabs[1].evaluate(() => {
    window.ignorePaste = true;
  });
  await fullInput.drop({ files: screenshot });
  await full.locator('img[alt="첨부 이미지 미리보기"]').waitFor();
  await fullInput.press('Enter');
  await tabs[1].waitForFunction(() => received.length === 1);
  assert.deepEqual(await counts(), [0, 1, 0]);
  await full.getByRole('button', { name: '전체 중단' }).click();
  await full.waitForTimeout(900);
  assert.deepEqual(await tabs[1].evaluate(() => questions), []);
  console.log('PASS full page mention isolation and cancellation without a text-only send');

  await tabs[2].evaluate(() => {
    const upload = document.querySelector('input[type=file]');
    upload.after(upload.cloneNode());
  });
  await fullInput.fill('@Claude 중복 첨부 방지');
  await fullInput.drop({ files: screenshot });
  await full.locator('img[alt="첨부 이미지 미리보기"]').waitFor();
  await fullInput.press('Enter');
  await full
    .getByText(/파일 첨부 실패/)
    .first()
    .waitFor();
  assert.deepEqual(await tabs[2].evaluate(() => questions), []);
  assert.deepEqual(
    await tabs[2]
      .locator('input[type=file]')
      .evaluateAll((inputs) => inputs.map((el) => el.files.length)),
    [0, 0],
  );
  await tabs[2]
    .locator('input[type=file]')
    .last()
    .evaluate((el) => el.remove());
  console.log('PASS Claude ignores unrelated inputs and rejects ambiguous uploads');

  // Simulate the attachment cards that appear before a thumbnail is painted.
  for (const tab of tabs.slice(1)) {
    await tab.evaluate(() => {
      document.body.setAttribute('data-test-hidden', '');
      const form = document.querySelector('form');
      const input = form.querySelector('input[type=file]');
      function showCard(file) {
        const card = document.createElement(input ? 'div' : 'uploader-file-preview');
        if (input) {
          card.dataset.testid = 'file-thumbnail';
          card.innerHTML = '<button type="button" aria-label="unrelated.png 삭제"></button>';
          card.dataset.expected = file.name;
        } else {
          card.innerHTML = '<gem-media-attachment></gem-media-attachment>';
        }
        form.append(card);
        form.setAttribute('aria-busy', 'true');
      }
      if (input) input.onchange = () => showCard(input.files[0]);
      else
        form.onpaste = (event) => {
          event.preventDefault();
          showCard(event.clipboardData.files[0]);
        };
    });
  }
  await fullInput.fill('@Gemini @Claude 도형');
  await fullInput.drop({ files: screenshot });
  await fullInput.press('Enter');
  for (const tab of tabs.slice(1)) {
    await tab.locator('form[aria-busy=true]').waitFor({ state: 'attached' });
    await tab.locator('form').evaluate((form) => {
      form.setAttribute('aria-busy', 'false');
      if (form.querySelector('uploader-file-preview')) form.querySelector('button').disabled = true;
    });
  }
  await full.waitForTimeout(1400);
  for (const tab of tabs.slice(1)) {
    assert.deepEqual(await tab.evaluate(() => questions), []);
    await tab.locator('form').evaluate((form) => {
      const card = form.querySelector('[data-testid=file-thumbnail]');
      if (card)
        card.querySelector('button').setAttribute('aria-label', card.dataset.expected + ' 삭제');
      else form.querySelector('button').disabled = false;
    });
  }
  for (const tab of tabs.slice(1)) {
    await tab.waitForFunction(() => questions.length > 0);
    assert.deepEqual(await tab.evaluate(() => questions), [['도형', 'false']]);
  }
  console.log('PASS delayed thumbnails, disabled send and mismatched file guard');

  // Claude changes the URL but paints neither the stop button nor the messages.
  const claude = tabs[2];
  // Automatic recovery requires the room's window to be focused, not only its tab.
  await full.evaluate(async () => {
    const room = await chrome.tabs.getCurrent();
    await chrome.windows.update(room.windowId, { focused: true });
    await chrome.tabs.update(room.id, { active: true });
  });
  await full.waitForFunction(
    async () => document.hasFocus() && (await chrome.windows.getCurrent()).focused,
  );
  await full.evaluate(() => {
    window.selectedTabs = [];
    chrome.tabs.onActivated.addListener(({ tabId }) => window.selectedTabs.push(tabId));
  });
  await claude.evaluate(() => {
    document.querySelector('[data-testid=chat-input]').replaceChildren();
    document.querySelector('[data-testid=file-thumbnail]').remove();
    document.querySelector('input[type=file]').value = '';
    history.replaceState({}, '', '/chat/test-image');
  });
  await full.waitForTimeout(2500);
  assert.deepEqual(await full.evaluate(() => window.selectedTabs), []);
  await full.waitForFunction(() => window.selectedTabs.length >= 2, null, {
    timeout: 18000,
    polling: 250,
  });
  const ids = await full.evaluate(async () => {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    return {
      selected: window.selectedTabs,
      room: (await chrome.tabs.getCurrent()).id,
      current: tabs.find((t) => t.active).id,
    };
  });
  assert.equal(ids.selected.length, 2);
  assert.notEqual(ids.selected[0], ids.room);
  assert.equal(ids.selected[1], ids.room);
  assert.equal(ids.current, ids.room);
  await claude.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<article><div data-testid="user-message"><p>도형</p></div></article><article><div data-testid="assistant-message"><div class="standard-markdown"><p>파란 사각형</p></div></div><button data-testid="action-bar-copy">복사</button></article>',
    );
  });
  await full.getByText('파란 사각형', { exact: true }).waitFor();
  await full.getByRole('button', { name: /@Claude 응답 중/ }).waitFor({ state: 'hidden' });
  assert.equal(await claude.evaluate(() => questions.length), 1);
  console.log(
    'PASS Claude image turn recovered once without a stop button or duplicate submission',
  );
} finally {
  await context.close();
  await rm(directory, { recursive: true, force: true });
}
