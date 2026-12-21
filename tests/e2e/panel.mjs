import { chromium } from 'playwright';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const extension = resolve('.output/chrome-mv3-guest');
const ctx = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROME_BIN || chromium.executablePath(),
  headless: true,
  viewport: null,
  args: [
    `--disable-extensions-except=${extension}`,
    `--load-extension=${extension}`,
    '--window-size=1440,900',
  ],
});
try {
  ctx.setDefaultTimeout(3500);
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const tab = await ctx.newPage();
  await tab.goto(new URL('/sidepanel.html', worker.url()).href);
  await tab.getByRole('group', { name: '모종 화단' }).waitFor();
  const width = await tab.evaluate(() => innerWidth);
  await tab.evaluate(async () =>
    chrome.sidePanel.open({ windowId: (await chrome.windows.getCurrent()).id }),
  );
  await tab.waitForFunction((w) => innerWidth < w - 350, width);
  console.log('panel open', width, await tab.evaluate(() => innerWidth));

  const expand = tab.getByRole('button', { name: '전체 화면 창 열기' });
  const [room] = await Promise.all([ctx.waitForEvent('page'), expand.click()]);
  await room.waitForURL('**/chat.html');
  await room.getByRole('group', { name: '모종 화단' }).waitFor();
  const info = (page) =>
    page.evaluate(async () => ({
      id: (await chrome.windows.getCurrent()).id,
      outer: outerWidth,
      inner: innerWidth,
    }));
  const source = await info(tab);
  const destination = await info(room);
  console.log({ source, destination });
  assert.notEqual(source.id, destination.id);
  assert(destination.outer - destination.inner < 100);
  assert(source.outer - source.inner > 200);
  await tab.bringToFront();
  await expand.click();
  await tab.waitForFunction(() => !document.querySelector('header button').disabled);
  assert.equal(ctx.pages().filter((p) => p.url() === room.url()).length, 1);
  const opened = ctx.waitForEvent('page');
  await tab.evaluate((windowId) => chrome.tabs.create({ windowId, url: 'about:blank' }), source.id);
  const another = await opened;
  await another.waitForFunction(() => outerWidth - innerWidth > 200);
  await tab.bringToFront();
  await tab.waitForFunction((w) => innerWidth < w - 200, width);

  // 외부 서비스 대신 로컬 입력창으로 세 연결 상태를 재현한다.
  await ctx.route('**/*', (route) => route.abort());
  for (const [url, body] of [
    ['https://chatgpt.com/', '<textarea id="prompt-textarea"></textarea>'],
    ['https://gemini.google.com/app', '<div contenteditable="true" class="ql-editor"></div>'],
    ['https://claude.ai/new', '<div contenteditable="true" data-testid="chat-input"></div>'],
  ]) {
    await ctx.route(url, (route) => route.fulfill({ contentType: 'text/html', body }));
    const ai = await ctx.newPage();
    await ai.goto(url);
  }
  await tab.bringToFront();
  await tab.setViewportSize({ width: 390, height: 800 });
  const garden = (page) => page.getByRole('group', { name: '모종 화단' });
  for (const page of [tab, room]) {
    await garden(page).locator('[data-talking]').nth(2).waitFor();
  }
  assert.equal(await tab.locator('section[aria-label="참여자"]').count(), 0);
  await garden(tab)
    .getByRole('button', { name: /ChatGPT .*캐릭터 변경/ })
    .click();
  await tab.getByRole('dialog').getByRole('button', { name: '배추' }).click();
  await garden(room)
    .getByRole('button', { name: /ChatGPT 배추/ })
    .waitFor();
  await tab.screenshot({ path: '/private/tmp/mojong-panel-three.png', animations: 'disabled' });
  await garden(tab)
    .getByRole('button', { name: /ChatGPT 배추/ })
    .click();
  const picker = tab.getByRole('dialog');
  assert.equal(await picker.locator('div button:enabled').count(), 7);
  assert.doesNotMatch(await picker.locator('div').innerText(), /Gemini|Claude|Muse/);
  await picker.screenshot({ path: '/private/tmp/mojong-available.png' });
  await picker.getByRole('button', { name: '물망초' }).click();
  await garden(room)
    .getByRole('button', { name: /ChatGPT 물망초/ })
    .waitFor();
  await tab.getByRole('button', { name: /@Claude/ }).click();
  assert.equal(await tab.getByLabel('메시지', { exact: true }).inputValue(), '@Claude ');
  for (const page of [room, tab]) {
    await page.bringToFront();
    const input = page.getByRole('combobox', { name: '메시지' });
    await input.fill('@');
    const list = page.getByRole('listbox');
    await list.waitFor();
    assert.equal(await list.getByRole('option').count(), 3);
    await input.press('ArrowDown');
    await list.getByRole('option', { name: '@Gemini', selected: true }).waitFor();
    if (page === tab) await page.screenshot({ path: '/private/tmp/mojong-autocomplete.png' });
    await input.press('Enter');
    assert.equal(await input.inputValue(), '@Gemini ');
    await input.pressSequentially('@');
    assert.equal(await list.getByRole('option').count(), 2);
    await input.press('ArrowUp');
    await input.press('Tab');
    assert.equal(await input.inputValue(), '@Gemini @Claude ');
    await input.fill('@cla');
    await list.getByRole('option', { name: '@Claude' }).click();
    assert.equal(await input.inputValue(), '@Claude ');
    await input.fill('@');
    await input.press('Escape');
    assert.equal(await list.count(), 0);
    await input.fill('@unknown hello');
    assert(await page.getByRole('button', { name: '보내기', exact: true }).isDisabled());
    await input.fill('첫 줄');
    await input.press('Shift+Enter');
    await page.keyboard.insertText('둘째 줄');
    assert.equal(await input.inputValue(), '첫 줄\n둘째 줄');
    await input.fill('오늘 뭐 해?');
    await page.getByText('전체 3명에게 보내기').waitFor();
    await input.fill('');
  }
  assert.equal(await garden(tab).getByRole('button', { name: /Muse/ }).count(), 0);
  const message = tab.getByLabel('메시지', { exact: true });
  await message.fill('@ChatGPT 첫 줄');
  await message.press('Shift+Enter');
  await tab.keyboard.insertText('둘째 줄');
  await message.press('Enter');
  assert.equal(await message.inputValue(), '');
  const chat = ctx.pages().find((page) => page.url() === 'https://chatgpt.com/');
  await chat.waitForFunction(() => document.querySelector('textarea').value === '첫 줄\n둘째 줄');
  console.log('keyboard, mouse, multiple mentions and all passed');
  console.log('shared garden, 3 connected fixtures, free defaults, mention passed');
  console.log('separate window, reuse and original panel passed');
} finally {
  await ctx.close();
}
