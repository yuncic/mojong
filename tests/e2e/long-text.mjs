import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { serve } from '../../tools/poc/serve.mjs';

const extension = resolve('.output/chrome-mv3');
const server = await serve(4177);
let context;
let secondServer;
try {
  context = await chromium.launchPersistentContext('', {
    headless: false,
    executablePath: process.env.CHROME_BIN || chromium.executablePath(),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const fixture = context.pages()[0];
  await fixture.goto('http://127.0.0.1:4177/demo');
  const panel = await context.newPage();
  await panel.goto(new URL('/chat.html', worker.url()).href);
  const input = panel.getByRole('combobox', { name: '메시지' });
  const send = panel.getByRole('button', { name: '보내기', exact: true });
  const prefix = '긴 답변 테스트\n';
  const message = prefix.padEnd(29999, '가') + '끝';
  const answer = '응답'.padEnd(99999, '나') + '끝';
  // 실제 붙여넣기 경로를 거치도록 격리된 테스트 페이지에서 복사한다.
  const source = fixture.locator('textarea');
  const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
  await fixture.bringToFront();
  await source.fill(message + '!');
  await source.press(modifier + '+a');
  await source.press(modifier + '+c');
  await source.fill('');
  await panel.bringToFront();
  await input.press(modifier + '+v');
  assert.ok((await input.inputValue()) === message + '!');
  await panel.getByRole('alert').waitFor({ timeout: 3000 });
  assert.ok(await send.isDisabled());
  await input.press('Backspace');
  assert.ok((await input.inputValue()) === message);
  await send.click({ timeout: 5000 });
  await panel.locator('footer').getByText('완료', { exact: true }).waitFor({ timeout: 6000 });
  assert.ok((await fixture.locator('article p').first().textContent()) === message);
  for (const path of ['chat', 'sidepanel']) {
    if (path === 'sidepanel') await panel.goto(new URL('/sidepanel.html', worker.url()).href);
    const last = panel.locator('article p').last();
    await last.waitFor({ timeout: 3000 });
    assert.ok((await last.textContent()) === answer);
    console.log(path, '30,000 input and 100,000 response matched');
  }
  secondServer = await serve(4178);
  const second = await context.newPage();
  await second.goto('http://127.0.0.1:4178/demo');
  await panel.bringToFront();
  await input.fill('@테스트1 첫 질문');
  await panel.getByRole('checkbox', { name: /번갈아 답하기/ }).check({ timeout: 4000 });
  const follow = panel.getByRole('textbox', { name: '후속 질문' });
  const instruction = '후속 질문\n'.padEnd(9999, '다') + '끝';
  await follow.fill(instruction + '!');
  assert.ok(await send.isDisabled());
  await follow.fill(instruction);
  await send.click({ timeout: 4000 });
  await second.locator('article p').first().waitFor({ timeout: 6000 });
  assert.ok((await second.locator('article p').first().textContent()).endsWith(instruction));
  await panel.locator('footer').getByText('완료', { exact: true }).waitFor({ timeout: 6000 });
  console.log('10,000 follow-up with newline matched');
  await input.fill('@테스트1 응답 초과 테스트');
  await send.click({ timeout: 5000 });
  await panel
    .locator('footer')
    .getByText(/100,000자/)
    .waitFor({ timeout: 6000 });
  assert.ok((await panel.locator('article p').last().textContent()).startsWith(answer));
  console.log('100,001 overflow preserved prefix and notice');
} finally {
  await context?.close();
  secondServer?.close();
  server.close();
}
