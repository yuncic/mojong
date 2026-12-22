import { chromium } from 'playwright';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { serve } from '../../tools/poc/serve.mjs';

const extension = resolve('.output/chrome-mv3');
const ctx = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROME_BIN || chromium.executablePath(),
  headless: true,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const server = await serve(4177);
try {
  ctx.setDefaultTimeout(5000);
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const room = await ctx.newPage();
  const panel = await ctx.newPage();
  await room.goto(new URL('/chat.html', worker.url()).href);
  await panel.setViewportSize({ width: 380, height: 780 });
  await panel.goto(new URL('/sidepanel.html', worker.url()).href);
  const pickers = (page) => page.locator('section button[aria-haspopup="dialog"]');
  const choices = ['토마토', '배추', '블루베리'];
  for (const [i, name] of choices.entries()) {
    const page = room;
    await pickers(page).nth(i).click();
    const picker = page.getByRole('dialog');
    assert.equal(await picker.locator('div button').count(), 8);
    assert.equal(await picker.locator('div button:disabled').count(), i);
    assert.doesNotMatch(await picker.locator('div').innerText(), /ChatGPT|Gemini|Claude|Muse/);
    if (!i) await page.screenshot({ path: '/private/tmp/mojong-picker.png' });
    await picker.getByRole('button', { name, exact: true }).click();
    await pickers(room).nth(i).filter({ hasText: name }).waitFor();
  }
  await room.reload();
  const tab = await ctx.newPage();
  await tab.goto('http://127.0.0.1:4177/demo');
  for (const page of [room, panel]) {
    const garden = page.getByRole('group', { name: '모종 화단' });
    await garden.getByRole('button', { name: /토마토 캐릭터 변경/ }).click();
    const modal = page.getByRole('dialog');
    assert.equal(await modal.locator('button:disabled').count(), 3);
    assert(await modal.getByRole('button', { name: /배추, 사용 중/ }).isDisabled());
    await page.screenshot({
      path: page === room ? '/private/tmp/newpicker.png' : '/private/tmp/panelpicker.png',
    });
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden' });
  }
  await panel.screenshot({ path: '/private/tmp/newpanel.png' });
  await room.screenshot({ path: '/private/tmp/mojong-characters.png' });
  for (const [i, name] of choices.entries())
    await pickers(room).nth(i).filter({ hasText: name }).waitFor();
  await pickers(room).first().click();
  await room.keyboard.press('Escape');
  await room.getByRole('dialog').waitFor({ state: 'hidden' });
  const input = room.getByRole('combobox', { name: '메시지' });
  await input.fill('@테스트1 첫 질문');
  await input.press('Enter');
  await room.getByText('완료', { exact: true }).waitFor();
  const author = (page) => page.getByRole('log').locator('article b').last();
  async function checkAvatar(page) {
    const icon = author(page).locator('svg');
    await icon.waitFor();
    assert.equal(await author(page).textContent(), '테스트1');
    assert.equal(await page.locator('article').first().locator('svg').count(), 0);
    assert.equal(await page.locator('article p').first().textContent(), '@테스트1 첫 질문');
    const gardenIcon = page
      .getByRole('group', { name: '모종 화단' })
      .getByRole('button', { name: /캐릭터 변경/ })
      .first()
      .locator('svg');
    assert.equal(await icon.innerHTML(), await gardenIcon.innerHTML());
    const avatar = await icon.boundingBox();
    const bubble = await page.locator('article p').last().boundingBox();
    if (page === panel) assert(bubble.y >= avatar.y + avatar.height);
    else assert(bubble.x > avatar.x + avatar.width && bubble.y < avatar.y + avatar.height);
  }
  for (const page of [room, panel]) await checkAvatar(page);
  await pickers(room).first().click();
  await room.getByRole('dialog').getByRole('button', { name: '당근', exact: true }).click();
  for (const page of [room, panel]) {
    await page.getByRole('button', { name: /당근 캐릭터 변경/ }).waitFor();
    await checkAvatar(page);
  }
  await pickers(room).nth(1).click();
  await panel.getByRole('button', { name: /당근 캐릭터 변경/ }).click();
  const same = (page) =>
    page.getByRole('dialog').getByRole('button', { name: '새싹', exact: true });
  await Promise.all([same(room).click(), same(panel).click()]);
  // 클릭 후 비동기 저장이 끝나야 두 화면의 동시 선택 결과를 검사할 수 있다.
  await room.waitForFunction(async () => {
    const saved = await chrome.storage.local.get('garden.picks');
    return Object.values(saved['garden.picks']).includes('새싹');
  });
  const saved = await room.evaluate(() => chrome.storage.local.get('garden.picks'));
  const values = Object.values(saved['garden.picks']);
  assert.equal(new Set(values).size, 3);
  assert(values.includes('새싹'));
  assert.equal(await panel.locator('section[aria-label="참여자"]').count(), 0);
  console.log(
    '8 characters, 3 independent selections, panel sync, reload, garden and Escape passed',
  );
} finally {
  server.close();
  await ctx.close();
}
