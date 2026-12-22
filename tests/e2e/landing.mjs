import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || chromium.executablePath(),
});
try {
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [844, 390],
    [320, 568],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('http://localhost:5173/');
    await page.locator('h1').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const story = page.getByRole('region', { name: '모종 사용 방법' });
    const chat = page.getByLabel('예시 대화');
    async function visit(id) {
      await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
      await page.waitForFunction(
        (expected) => document.querySelector('a[aria-current="step"]')?.hash === expected,
        `#${id}`,
        { timeout: 3000 },
      );
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    await visit('compare');
    await story.getByText('같은 질문을 세 번씩 하나요?').waitFor({ timeout: 3000 });
    await visit('panel');
    await visit('garden');
    await chat.getByText('모두 모였어요!').waitFor({ timeout: 3000 });
    await visit('mention');
    await chat.getByText('@ChatGPT @Gemini @Claude', { exact: true }).waitFor({ timeout: 3000 });
    await visit('answers');
    await chat.getByText(/두 팀으로/).waitFor({ timeout: 3000 });
    assert.equal(await chat.getByText(/비가 온대/).count(), 0);
    await visit('demo');
    await chat.getByText(/4만 원/).waitFor({ timeout: 3000 });
    assert.equal(await chat.getByText(/비가 온대/).count(), 1);
    await visit('install');
    const install = story.getByRole('link', { name: 'Chrome에 추가' });
    await install.waitFor({ timeout: 3000 });
    assert.match(await install.getAttribute('href'), /chromewebstore.google.com\/detail\/mojong\//);
    await visit('answers');
    await chat.getByText(/비가 온대/).waitFor({ state: 'detached', timeout: 3000 });
    await visit('home');
    await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 3000 });
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width, 'passed');
  }
} finally {
  await browser.close();
}
