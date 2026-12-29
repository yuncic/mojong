import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const extension = resolve('.output/chrome-mv3-guest');
const quotes = [
  ['업체', '금액', '포함 항목', '추가 비용'],
  ['한빛', '250,000원', '설치와 배송', '주말 방문 30,000원'],
  ['다온', '280,000원', '설치, 배송, 철거', '없음'],
];
const htmlTable = `<h3>견적 비교</h3><table>${quotes
  .map((row, index) => {
    const tag = index ? 'td' : 'th';
    return `<tr>${row.map((value) => `<${tag}>${value}</${tag}>`).join('')}</tr>`;
  })
  .join('')}</table>`;
const html =
  htmlTable +
  '<div>[참고]: https://example.org</div><div><span>*별도 문의*</span></div>' +
  '<p>할인은 <strong>10%</strong>입니다.</p><p><strong>한빛</strong>이 기본 비용이 더 저렴합니다.</p>';
const details = [
  ['업체', '금액', '포함 항목', '추가 비용', 'VAT', '지원', '유효 기간', '비고'],
  [
    '한빛',
    '250,000원',
    '설치와 배송',
    '주말 방문 30,000원',
    '포함',
    'Phone',
    '30 days',
    '서울 외 지역은 예약 전에 방문 가능 시간과 출장비를 확인해 주세요. Weekend support is available upon request.',
  ],
];
const python = 'def total(price):\n    return price * 2';
const typescript = `const message: string = "${'long line '.repeat(24)}";`;
const markdown = [
  '### 상세 견적',
  '',
  ...[details[0], details[0].map(() => '---'), details[1]].map((row) => `| ${row.join(' | ')} |`),
  '',
  '일반 설명과 **강조**',
  '',
  '- 검토 필요',
  '',
  '```txt',
  '**강조 아님**',
  '```',
  '',
  '```python',
  python,
  '```',
  '',
  '```typescript',
  typescript,
  '```',
  '',
  '[링크](javascript:alert(1)) ![사진](https://example.invalid/image.png)',
  '',
  '<script>alert(1)</script>',
  '',
  '<img src="https://example.invalid/test" onerror="alert(1)">',
].join('\n');

const context = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROME_BIN || chromium.executablePath(),
  headless: true,
  args: [
    '--host-resolver-rules=MAP * ~NOTFOUND',
    `--disable-extensions-except=${extension}`,
    `--load-extension=${extension}`,
  ],
});
async function fixture(url, editor, markup) {
  const tab = await context.newPage();
  await tab.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<form>${editor}<button aria-label="Send">Send</button></form><main></main>`,
    }),
  );
  await tab.goto(url);
  await tab.evaluate((template) => {
    document.querySelector('form').onsubmit = (event) => {
      event.preventDefault();
      const input = document.querySelector('textarea,[contenteditable]');
      const question = input.value || input.textContent;
      input.value = '';
      input.replaceChildren();
      document.querySelector('#answer')?.removeAttribute('id');
      document
        .querySelector('main')
        .insertAdjacentHTML('beforeend', template + '<button aria-label="Stop">Stop</button>');
      document.querySelector('#question').textContent = question;
      document.querySelector('#question').removeAttribute('id');
      document.querySelector('#answer').textContent = '| 업체 | 금액 |';
    };
  }, markup);
  return tab;
}

async function checkTable(table, expected, narrow) {
  const cells = await table.evaluate((node) =>
    Array.from(node.rows, (row) => Array.from(row.cells, (cell) => cell.textContent)),
  );
  assert.deepEqual(cells, expected);
  assert.equal(await table.getByRole('columnheader').count(), expected[0].length);
  if (!narrow) return;
  // 표 안에서만 스크롤하고, 마지막 열도 끝까지 읽을 수 있어야 한다.
  const reachedLastColumn = await table.evaluate((node) => {
    const region = node.closest('[role="region"]');
    region.scrollLeft = region.scrollWidth;
    const right = node.rows[0].lastElementChild.getBoundingClientRect().right;
    return region.scrollLeft > 0 && right <= region.getBoundingClientRect().right + 1;
  });
  assert(reachedLastColumn);
}

try {
  context.setDefaultTimeout(10000);
  const requests = [];
  await context.route(/^https?:/, (route) => {
    requests.push(route.request().url());
    return route.abort();
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  // 실제 콘텐츠 스크립트가 보내는 이벤트 순서만 관찰하고 답변 본문은 기록하지 않는다.
  await worker.evaluate(() => {
    self.answerEvents = [];
    chrome.runtime.onConnect.addListener((port) => {
      if (port.name !== 'lab') return;
      const url = port.sender.url;
      port.onMessage.addListener(({ type, id, markdown }) => {
        if (['snapshot', 'delta', 'done'].includes(type)) {
          self.answerEvents.push({ url, type, id, formatted: Boolean(markdown) });
        }
      });
    });
  });
  const panel = context.pages()[0];
  panel.on('dialog', async (dialog) => {
    requests.push(dialog.message());
    await dialog.dismiss();
  });
  const tabs = [
    await fixture(
      'https://chatgpt.com/',
      '<textarea id="prompt-textarea"></textarea>',
      '<div data-message-author-role="user" id="question"></div><div data-message-author-role="assistant"><div class="markdown" id="answer" style="white-space:pre-wrap"></div></div><button aria-label="복사">copy</button>',
    ),
    await fixture(
      'https://gemini.google.com/app',
      '<div class="ql-editor" contenteditable="true"></div>',
      '<user-query id="question"></user-query><model-response><message-content><div class="markdown" id="answer"></div></message-content><message-actions><copy-button><button>copy</button></copy-button></message-actions></model-response>',
    ),
    await fixture(
      'https://claude.ai/new',
      '<div contenteditable="true" data-testid="chat-input"></div>',
      '<article><div data-testid="user-message"><p id="question"></p></div></article><article><div data-testid="assistant-message"><div class="standard-markdown" id="answer"></div><button data-testid="action-bar-copy">Copy</button></div></article>',
    ),
  ];
  await panel.setViewportSize({ width: 1440, height: 1040 });
  await panel.goto(new URL('/chat.html', worker.url()).href);
  await panel.bringToFront();
  await panel.getByText('중계 연결됨').nth(2).waitFor();
  const answers = panel.locator('article[data-speaker="@"]');
  for (const [format, response, expectedTable] of [
    ['HTML', html, quotes],
    ['GFM', markdown, details],
  ]) {
    const previous = await answers.count();
    await panel.getByLabel('메시지', { exact: true }).fill(`${format} 견적을 표로 비교해 줘.`);
    await panel.getByRole('button', { name: '보내기', exact: true }).click();
    await answers.filter({ hasText: '| 업체 | 금액 |' }).nth(2).waitFor();
    assert(await panel.getByRole('button', { name: '전체 중단' }).isVisible());
    if (format === 'HTML') {
      for (const tab of tabs) {
        await tab.locator('#answer').evaluate((node, table) => (node.innerHTML = table), htmlTable);
      }
      await answers
        .getByRole('table')
        .nth(tabs.length - 1)
        .waitFor();
    }
    for (const tab of tabs) {
      await tab.evaluate(
        ({ format, response }) => {
          const target = document.querySelector('#answer');
          if (format === 'HTML') target.innerHTML = response;
          else target.textContent = response;
          document.querySelector('[aria-label="Stop"]').remove();
        },
        { format, response },
      );
    }
    await panel.getByText('완료', { exact: true }).waitFor();
    const events = await worker.evaluate(() => self.answerEvents.splice(0));
    for (const tab of tabs) {
      const turn = events.filter((event) => event.url === tab.url());
      assert.equal(new Set(turn.map((event) => event.id)).size, 1);
      assert.equal(turn.at(-1).type, 'done');
      const updates = turn.slice(0, -1);
      assert(updates.length >= (format === 'HTML' ? 3 : 2));
      assert(updates.every((event) => event.type === 'snapshot' && event.formatted));
    }
    const expected = previous + tabs.length;
    const history = await panel.evaluate(async () => {
      const saved = await chrome.storage.session.get('chat.history');
      return saved['chat.history'];
    });
    const rows = history.rows.slice(-tabs.length);
    for (const row of rows) {
      if (format === 'GFM') assert.equal(row.text, markdown);
      else {
        assert.equal(row.markdown, true);
        assert(row.text.includes('| 업체 | 금액 | 포함 항목 | 추가 비용 |'));
        assert(row.text.includes('| --- | --- | --- | --- |'));
        assert(row.text.includes('**10%**'));
        assert(row.text.includes('\\*별도 문의\\*'));
        assert(row.text.endsWith('**한빛**이 기본 비용이 더 저렴합니다.'));
      }
    }
    assert.equal(history.lastAnswer, rows.find((row) => row.member === history.latest.member).text);
    for (const [page, width] of [
      ['chat', 1440],
      ['sidepanel', 360],
    ]) {
      await panel.setViewportSize({ width, height: 1040 });
      if (!panel.url().endsWith(page + '.html'))
        await panel.goto(new URL('/' + page + '.html', worker.url()).href);
      await answers
        .filter({ hasText: '한빛' })
        .nth(expected - 1)
        .waitFor();
      await answers.nth(previous).evaluate((answer) => answer.scrollIntoView({ block: 'start' }));
      await panel.screenshot({
        path: `.output/markdown-after-${format}-${page}.png`,
        animations: 'disabled',
      });
      assert.equal(await answers.getByRole('table').count(), expected);
      for (const answer of (await answers.all()).slice(previous)) {
        await checkTable(answer.getByRole('table'), expectedTable, width === 360);
        assert.equal(await answer.getByRole('heading').count(), 1);
        if (format === 'HTML') {
          assert.deepEqual(await answer.locator('strong').allTextContents(), ['10%', '한빛']);
          assert((await answer.innerText()).includes('[참고]: https://example.org'));
          assert((await answer.innerText()).includes('*별도 문의*'));
          assert((await answer.innerText()).includes('할인은 10%입니다.'));
        } else {
          assert.equal(await answer.locator('strong').textContent(), '강조');
          assert.equal(await answer.getByRole('listitem').textContent(), '검토 필요');
          assert.equal(await answer.locator('pre code').first().textContent(), '**강조 아님**');
          for (const [name, code] of [
            ['Python', python],
            ['TypeScript', typescript],
          ]) {
            const pre = answer.locator(`pre[aria-label="${name}"]`);
            assert.equal(await pre.textContent(), code);
            assert((await pre.locator('.hljs-keyword').count()) > 0);
            if (name === 'TypeScript')
              assert(await pre.evaluate((element) => element.scrollWidth > element.clientWidth));
          }
        }
      }
      if (format === 'GFM') {
        const row = answers.nth(previous);
        await row.getByRole('button', { name: 'Python 복사' }).scrollIntoViewIfNeeded();
        await row.locator('pre[aria-label="TypeScript"]').scrollIntoViewIfNeeded();
        await panel.screenshot({ path: `.output/46-${page}.png` });
        await row.getByRole('button', { name: 'Python 복사' }).click();
        await row.getByText('복사됨', { exact: true }).waitFor();
        assert.equal(
          await panel.evaluate(
            async () =>
              (await chrome.storage.session.get('chat.history'))['chat.history'].lastAnswer,
          ),
          markdown,
        );
      }
      if (width === 360)
        await panel.screenshot({
          path: `.output/markdown-after-${format}-scroll.png`,
          animations: 'disabled',
        });
      assert(
        await panel
          .getByRole('log')
          .evaluate(
            (log) =>
              log.scrollWidth === log.clientWidth &&
              document.documentElement.scrollWidth === innerWidth,
          ),
      );
      assert.equal(
        await answers.locator('script,iframe,img[src],a[href^="javascript:"]').count(),
        0,
      );
      assert.deepEqual(requests, []);
    }
  }
  console.log('PASS HTML and GFM quote tables in chat and side panel for three simulated AI tabs');
} finally {
  await context.close();
}
