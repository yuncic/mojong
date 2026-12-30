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
    [568, 320],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(process.env.LANDING_URL || 'http://localhost:5173/');
    await page.locator('h1').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const story = page.getByRole('region', { name: '모종 사용 방법' });
    const chat = story.getByRole('region', { name: '예시 대화' });
    const storeUrl = await page
      .getByRole('banner')
      .getByRole('link', { name: 'Chrome에 추가' })
      .getAttribute('href');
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
    assert.doesNotMatch(await story.ariaSnapshot(), /chatgpt\.com|gemini\.google\.com|claude\.ai/);
    await visit('repeat');
    await story.getByText('파일도 매번 다시 올리나요?').waitFor({ timeout: 3000 });
    await visit('panel');
    await visit('garden');
    await chat.getByText('모두 모였어요!').waitFor({ timeout: 3000 });
    await visit('mention');
    await chat.getByText(/연결된 AI 전체/).waitFor({ timeout: 3000 });
    await chat.getByRole('link', { name: '확인' }).click({ timeout: 3000 });
    await chat.getByRole('link', { name: '이 답변으로 토론하기' }).waitFor({ timeout: 3000 });
    assert.equal(await chat.getByRole('row').count(), 4);
    await chat.getByText(/최장 지원 새봄/).waitFor({ timeout: 3000 });
    assert.equal(await chat.getByText(/예산은 500만 원/).count(), 0);
    async function waitForAnswers() {
      await page.waitForFunction(
        () =>
          Math.abs(
            document.querySelector('#answers').getBoundingClientRect().top -
              document.querySelector('header').offsetHeight,
          ) < 1,
        null,
        { timeout: 3000 },
      );
    }
    await waitForAnswers();
    for (const viewport of [
      { width: height, height: width },
      { width, height },
    ]) {
      await page.setViewportSize(viewport);
      // Include ScrollTrigger's delayed refresh and the 320 ms scrub in the check.
      await page.waitForTimeout(700);
      await waitForAnswers();
      await chat.getByText(/최장 지원 새봄/).waitFor({ timeout: 3000 });
      assert.equal(await story.locator('[aria-current="step"]').getAttribute('href'), '#answers');
      assert.equal(await chat.getByText(/예산은 500만 원/).count(), 0);
    }
    await chat.getByRole('link', { name: '이 답변으로 토론하기' }).click();
    for (const [line, action] of [
      [/Claude는 한빛/, 'Claude 답변 보기'],
      [/ChatGPT, 한 달은/, 'Gemini 답변 보기'],
      [/Claude, 새봄은 5주/, '끼어들기'],
      [/예산은 500만 원/, 'ChatGPT 답변 보기'],
      [/Gemini 말대로/, 'Claude 답변 보기'],
      [/새봄은 50만 원/, 'Gemini 답변 보기'],
    ]) {
      await chat.getByText(line).waitFor({ timeout: 3000 });
      await chat.getByRole('link', { name: action }).click({ timeout: 3000 });
    }
    await chat.getByText(/두 조건을 모두 충족/).waitFor({ timeout: 3000 });
    await chat.getByText('토론 완료').waitFor({ timeout: 3000 });
    await visit('code');
    const copy = chat.getByRole('button', { name: 'Python 복사' });
    await copy.waitFor({ timeout: 3000 });
    const codeFits = await chat.locator('pre').evaluate((element) => {
      const region = element.closest('[role="region"]').getBoundingClientRect();
      const block = element.parentElement.getBoundingClientRect();
      return (
        element.scrollWidth <= element.clientWidth &&
        block.bottom <= region.bottom + 1 &&
        block.top >= region.top - 1
      );
    });
    assert.ok(codeFits, '코드 블록이 예시 대화 안에 들어와야 합니다.');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await copy.click();
    await copy.getByText('복사됨').waitFor({ timeout: 3000 });
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      await chat.locator('pre code').textContent(),
    );
    await visit('install');
    const install = story.getByRole('link', { name: 'Chrome에 추가' });
    await install.waitFor({ timeout: 3000 });
    assert.equal(await install.getAttribute('href'), storeUrl);
    assert.match(await install.getAttribute('href'), /chromewebstore.google.com\/detail\/mojong\//);
    await visit('answers');
    await chat.getByText(/예산은 500만 원/).waitFor({ state: 'detached', timeout: 3000 });
    await visit('home');
    await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 3000 });
    const direct = await context.newPage();
    await direct.goto(new URL('#opening', page.url()).href);
    await direct.getByRole('link', { name: 'Claude 답변 보기' }).waitFor({ timeout: 3000 });
    await direct.close();
    assert.deepEqual(errors, []);
    await context.close();
    console.log(width, 'passed');
  }
} finally {
  await browser.close();
}
