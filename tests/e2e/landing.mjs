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
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: width === 390 ? 'reduce' : 'no-preference',
    });
    page.setDefaultTimeout(5000);
    page.on('pageerror', (error) => console.error(error));
    await page.goto('http://localhost:5173/');
    await page.locator('h1').waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await page.screenshot({ path: `/private/tmp/hero-${width}.png` });
    assert.doesNotMatch(await page.locator('body').innerText(), /Muse/);
    await page.locator('#home a[href="#demo"]').last().click();
    const demo = page.locator('#demo');
    await page.waitForFunction(
      () => Math.abs(document.querySelector('#demo').getBoundingClientRect().top) < 1,
      null,
      { timeout: 3000 },
    );
    await demo.getByRole('button', { name: 'Claude 추가' }).click();
    await demo.getByText('1명 참여 중').waitFor();
    await demo
      .locator('div > svg')
      .first()
      .evaluate((svg) => Promise.all(svg.getAnimations().map((animation) => animation.finished)));
    await page.screenshot({ path: `/private/tmp/room-${width}.png` });
    for (const name of ['Gemini', 'ChatGPT'])
      await demo.getByRole('button', { name: `${name} 추가` }).click();
    await demo.getByRole('button', { name: '예시 질문 보내기' }).click();
    const next = demo.getByText('다음 답변 보기', { exact: false });
    for (let i = 0; i < 4; i++) await next.click();
    await demo.getByRole('button', { name: '끼어들기 메시지 보내기' }).click();
    const chat = demo.getByLabel('예시 대화');
    await chat.getByText(/비가 온대/).waitFor();
    for (let i = 0; i < 5; i++) {
      await next.click();
      assert(await chat.evaluate((el) => el.scrollHeight <= el.clientHeight), '대화 영역 넘침');
    }
    await chat.getByText(/최대 4만 원/).waitFor();
    await page.screenshot({ path: `/private/tmp/story-${width}.png` });
    await demo.getByText(/처음부터/).click();
    await demo.getByText('0명 참여 중').waitFor();
    const bounds = await demo.boundingBox();
    const top = bounds.y + (await page.evaluate(() => window.scrollY));
    for (const count of [1, 2, 3, 2, 0]) {
      await page.evaluate(
        (y) => window.scrollTo({ top: y, behavior: 'instant' }),
        ((bounds.height - height) * count) / 14 + top,
      );
      await demo.getByText(`${count}명 참여 중`).waitFor();
      assert.equal(await demo.locator('button[aria-label$=" 추가"]').count(), 3 - count);
    }
    console.log(width, 'passed');
    await page.close();
  }
} finally {
  await browser.close();
}
