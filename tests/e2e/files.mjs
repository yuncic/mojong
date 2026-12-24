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
      const originalSetTimeout=window.setTimeout;
      window.setTimeout=(callback,delay,...args)=>originalSetTimeout(callback,window.slowUploadChecks&&(delay===200||delay===80)?60000:delay,...args);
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
        received.push([file.name,file.type,file.size]);
        if(window.ignorePaste)return;
        if (!file.type.startsWith('image/')) {
          const card=document.createElement(form.querySelector('.ql-editor')?'uploader-file-preview':'div');
          if(form.querySelector('.ql-editor')){
            const label=document.createElement('span');
            label.id='upload-tooltip';
            label.textContent=file.name.endsWith('.csv')?'':file.name;
            document.body.append(label);
            const stem=file.name.slice(0,file.name.lastIndexOf('.'));
            const shown=file.name.endsWith('.csv')?stem.slice(0,10)+'...'+stem.slice(-10):stem;
            card.innerHTML='<gem-attachment aria-describedby="upload-tooltip"><span class="gem-attachment-extension-label">'+file.name.split('.').at(-1)+'</span><span class="gem-attachment-text">'+shown+'</span></gem-attachment>';
          }else if(!input){
            card.className='composer-attachment-surface';
            card.innerHTML='<button class="composer-attachment-surface" type="button" aria-label="'+file.name+'">PDF</button>';
          }else{
            card.dataset.testid='file-thumbnail';
            card.textContent=file.name;
          }
          card.dataset.uploading='true';
          form.append(card);
          window.finishAttachment=()=>card.dataset.uploading='false';
          return;
        }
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

try {
  await context.route('https://**/*', (route) => route.abort());
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const page = await context.newPage();
  await page.setViewportSize({ width: 380, height: 850 });
  await page.goto(new URL('/sidepanel.html', worker.url()).href);
  const input = page.getByRole('combobox', { name: '메시지' });
  const cases = [
    ['pdf', 'application/pdf', 'pick'],
    ['txt', 'text/plain', 'paste'],
    ['md', 'text/markdown', 'drop'],
    ['csv', 'text/csv', 'pick'],
  ];
  for (const [extension, type, method] of cases) {
    const tabs = [];
    for (const service of services) tabs.push(await createTab(service));
    if (extension === 'csv') {
      for (const tab of tabs)
        await tab.evaluate(() => {
          window.slowUploadChecks = true;
        });
    }
    await page.getByRole('button', { name: 'Claude 탭 보기' }).first().waitFor();
    const name = 'mojong-문서-검증.' + extension;
    const bytes = 'MOJONG-32-CHECK: GREEN-47';
    const question = extension.toUpperCase() + ' 파일의 검증 코드를 알려줘';
    await input.fill(question);
    if (method === 'pick') {
      const path = resolve(directory, name);
      await writeFile(path, bytes);
      await page.getByLabel('파일 첨부', { exact: true }).setInputFiles(path);
    } else if (method === 'drop') {
      const path = resolve(directory, name);
      await writeFile(path, bytes);
      await input.drop({ files: path });
    } else {
      await input.evaluate(
        (el, { name, type, bytes }) => {
          const data = new DataTransfer();
          data.items.add(new File([bytes], name, { type }));
          el.dispatchEvent(
            new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
          );
        },
        { name, type, bytes },
      );
    }
    await page
      .getByRole('complementary', { name: '첨부 파일' })
      .getByText(name, { exact: true })
      .waitFor();
    // Cancel broadcasts before exercising the same attachment again.
    page.once('dialog', (d) => d.dismiss());
    await input.press('Enter');
    assert.equal(await input.inputValue(), question);
    assert.equal(await page.getByText(name, { exact: true }).count(), 1);
    assert.deepEqual(
      await Promise.all(tabs.map((t) => t.evaluate(() => received.length))),
      [0, 0, 0],
    );
    page.once('dialog', (d) => d.accept());
    await input.press('Enter');
    for (const tab of tabs) await tab.waitForFunction(() => received.length === 1);
    // Hold every card busy longer than the adapter's 400ms stability window.
    await new Promise((resolve) => setTimeout(resolve, 2200));
    for (const tab of tabs) {
      assert.deepEqual(await tab.evaluate(() => questions), [], '업로드 중에는 제출하지 않는다');
    }
    for (const tab of tabs) {
      await tab.waitForFunction(() => received.length === 1);
      const uploaded = await tab.evaluate(() => received[0]);
      assert.match(uploaded[0], new RegExp('^mojong-[0-9a-f-]+\\.' + extension + '$'));
      assert.equal(uploaded[1], type);
      assert.equal(uploaded[2], Buffer.byteLength(bytes));
      assert.deepEqual(await tab.evaluate(() => questions), []);
      if (extension === 'csv') {
        await tab.evaluate(() => {
          const card = document.querySelector(
            'uploader-file-preview,[data-testid="file-thumbnail"],.composer-attachment-surface',
          );
          const extra = card.cloneNode(true);
          extra.id = 'unexpected-file';
          extra.dataset.uploading = 'false';
          card.after(extra);
        });
        await tab.evaluate(() => window.finishAttachment());
        await new Promise((resolve) => setTimeout(resolve, 700));
        assert.deepEqual(await tab.evaluate(() => questions), []);
        await tab.locator('#unexpected-file').evaluate((el) => el.remove());
      } else {
        await tab.evaluate(() => window.finishAttachment());
      }
      await tab.waitForFunction(() => questions.length === 1);
      assert.equal((await tab.evaluate(() => questions[0]))[0], question);
    }
    await page.waitForFunction(async (question) => {
      const history = (await chrome.storage.session.get('chat.history'))['chat.history'];
      return history?.rows.some(
        (row) => row.text.includes('[파일]') && row.text.includes(question),
      );
    }, question);
    const history = await worker.evaluate(async () =>
      JSON.stringify(await chrome.storage.session.get('chat.history')),
    );
    assert(!history.includes(name), '원본 문서 파일명은 대화 기록에 저장하지 않는다');
    assert(!history.includes(bytes), '첨부 원문은 대화 기록에 저장하지 않는다');
    assert(
      !history.includes(Buffer.from(bytes).toString('base64')),
      '첨부 인코딩은 대화 기록에 저장하지 않는다',
    );
    // End the test turn without waiting for a generated fixture answer.
    await page.getByRole('button', { name: '전체 중단', exact: true }).click();
    for (const tab of tabs) await tab.close();
    await page.getByRole('button', { name: 'Claude 탭 열기' }).first().waitFor();
    console.log(
      'PASS',
      extension,
      method,
      '3 recipients, cancel, upload gating and history privacy',
    );
  }
} finally {
  await context.close();
  await rm(directory, { recursive: true, force: true });
}
