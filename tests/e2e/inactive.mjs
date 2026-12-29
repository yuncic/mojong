import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const extension = resolve('.output/chrome-mv3-guest');
const context = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROME_BIN || chromium.executablePath(),
  headless: false,
  args: [
    '--host-resolver-rules=MAP * ~NOTFOUND',
    '--disable-extensions-except=' + extension,
    '--load-extension=' + extension,
  ],
});

async function createFixture(url, editor, response) {
  const page = await context.newPage();
  await page.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<form>${editor}<button aria-label="보내기">Send</button></form><main></main>
    <script>
      document.querySelector('form').onsubmit = event => {
        event.preventDefault();
        const input = document.querySelector('[contenteditable], textarea');
        input.value = '';
        input.replaceChildren();
        document.querySelector('main').innerHTML = ${JSON.stringify(response)};
      };
    </script>`,
    }),
  );
  await page.goto(url);
  return page;
}

try {
  await context.route('https://**/*', (route) => route.abort());
  const isMojong = (worker) => worker.url().endsWith('/background.js');
  const worker =
    context.serviceWorkers().find(isMojong) ??
    (await context.waitForEvent('serviceworker', { predicate: isMojong, timeout: 7000 }));
  const panel = context.pages()[0] ?? (await context.newPage());
  panel.setDefaultTimeout(10000);
  await panel.goto(new URL('/sidepanel.html', worker.url()).href);
  const gemini = await createFixture(
    'https://gemini.google.com/app',
    '<input-area-v2><div class="ql-editor" contenteditable="true"></div><speech-dictation-mic-button><button type="button"><mat-icon fonticon="mic">mic</mat-icon></button></speech-dictation-mic-button></input-area-v2>',
    '<user-query>19+24</user-query><model-response><div class="model-response-label-announcer" aria-busy="false"></div><message-content><div class="markdown" aria-busy="true">4</div></message-content></model-response><button aria-label="중지">stop</button>',
  );
  const claude = await createFixture(
    'https://claude.ai/new',
    '<div contenteditable="true" data-testid="chat-input"></div>',
    '<article><div data-testid="user-message"><p>19+24</p></div></article>' +
      '<article aria-busy="true"><div data-testid="assistant-message"><div class="standard-markdown"><p>Claude 응답</p><button>복사</button><ul><li>사과</li><li>배</li></ul></div></div><button data-testid="action-bar-copy">복사</button></article>',
  );
  await panel.bringToFront();
  await panel.getByRole('button', { name: 'Claude 탭 보기' }).first().waitFor();
  assert(await panel.evaluate(async () => (await chrome.tabs.getCurrent()).active));
  await panel.getByLabel('메시지', { exact: true }).fill('19+24');
  await panel.getByRole('button', { name: '보내기', exact: true }).click();
  await panel.getByText('4', { exact: true }).waitFor();
  await gemini.locator('button[aria-label="중지"]').evaluate((node) => node.remove());
  await panel.waitForTimeout(1900);
  assert.equal(await panel.getByRole('button', { name: /응답 중/ }).count(), 2);
  // A completion signal can arrive before the widget has rendered its content.
  await claude.locator('article[aria-busy]').evaluate((article) => {
    article
      .querySelector('.standard-markdown')
      .insertAdjacentHTML('beforeend', '<new-widget>미완성<button>복사</button></new-widget>');
    article.setAttribute('aria-busy', 'false');
  });
  await panel.waitForTimeout(1200);
  assert.equal(await panel.getByRole('button', { name: /@Claude 응답 중/ }).count(), 1);
  assert.equal(await panel.getByText(/미완성|복사/).count(), 0);
  assert.equal(await panel.getByText(/^Claude 응답/).count(), 1);
  await claude.locator('article[aria-busy]').evaluate((article) => {
    article.querySelector('new-widget').outerHTML = '<pre><code>const answer = 43;</code></pre>';
  });
  await gemini.locator('.markdown').evaluate((node) => {
    node.innerHTML =
      '<p><span class="first-token">4</span><span class="animating" style="visibility:hidden">3</span></p>';
  });
  await panel.getByText('43', { exact: true }).waitFor();
  await gemini.locator('.markdown').evaluate((node) => {
    node.innerHTML = [
      '<p>시작<response-element><source-footnote><sup>mojong-123.png</sup></source-footnote></response-element><sources-carousel-inline><source-inline-chip>mojong-123.png</source-inline-chip></sources-carousel-inline></p><div style="visibility:hidden">',
      '<response-element><table-block><button>복사</button><table>',
      '<tr><th>수</th><th>제곱</th></tr><tr><td>7</td><td>49</td></tr>',
      '</table></table-block></response-element>',
      '<code-block><button>실행</button><pre><code>if (ok) {\n  <span>run();</span>\n}</code></pre></code-block>',
      '<ol start="2"><li>둘<ul><li>하위</li></ul></li><li>셋</li></ol>',
      '<p><span aria-hidden="true">장식</span>끝</p></div>',
    ].join('');
  });
  await panel.waitForTimeout(2100);
  assert.equal(await panel.getByRole('button', { name: /@Gemini 응답 중/ }).count(), 1);
  // Playwright forces document.hidden to false on attached targets.
  // Also exercise the regular completion path with an unrelated busy region.
  await gemini.locator('model-response').evaluate((node) => {
    node
      .querySelector('.markdown')
      .insertAdjacentHTML('beforeend', '<code-block><button>복사</button>미완성</code-block>');
    node.querySelector('.markdown').setAttribute('aria-busy', 'false');
    node.insertAdjacentHTML(
      'beforeend',
      '<div class="hotline-card-live-region" aria-busy="true"></div><message-actions><copy-button><button>Copy</button></copy-button></message-actions>',
    );
  });
  await panel.waitForTimeout(1200);
  assert.equal(await panel.getByRole('button', { name: /@Gemini 응답 중/ }).count(), 1);
  assert.equal(await panel.getByText(/미완성|복사/).count(), 0);
  await gemini
    .locator('code-block')
    .last()
    .evaluate((block) => block.remove());
  await panel.getByText('완료', { exact: true }).waitFor();
  assert.equal(await panel.getByText(/mojong-123/).count(), 0);
  assert.equal(await panel.getByText('43', { exact: true }).count(), 0);
  // 전달할 Markdown과 렌더링한 결과를 확인한다.
  const rows = await panel.evaluate(async () => {
    const saved = await chrome.storage.session.get('chat.history');
    return saved['chat.history'].rows;
  });
  const claudeText = rows.find((row) => row.member === 'C').text;
  assert(claudeText.includes('- 사과\n- 배'));
  assert(claudeText.endsWith('const answer = 43;\n```'));
  assert(!claudeText.includes('복사'));
  const answer = rows.find((row) => row.member === 'B').text;
  assert.match(answer, /수 \| 제곱 \|\n\| --- \| --- \|\n\| 7 \| 49/);
  assert(answer.includes('if (ok) {\n  run();\n}'));
  assert(answer.includes('2. 둘\n   - 하위\n3. 셋'));
  assert(answer.endsWith('끝'));
  assert.doesNotMatch(answer, /복사|실행|장식/);
  const claudeAnswer = panel.locator('article').filter({ hasText: 'Claude 응답' });
  assert.deepEqual(await claudeAnswer.getByRole('listitem').allTextContents(), ['사과', '배']);
  const geminiAnswer = panel.locator('article').filter({ hasText: '시작' });
  assert.deepEqual(await geminiAnswer.getByRole('columnheader').allTextContents(), ['수', '제곱']);
  assert.deepEqual(await geminiAnswer.getByRole('cell').allTextContents(), ['7', '49']);
  assert.equal(await geminiAnswer.locator('ol').getAttribute('start'), '2');
  assert.equal(await geminiAnswer.locator('ol ul li').textContent(), '하위');
  assert(await panel.evaluate(async () => (await chrome.tabs.getCurrent()).active));
  // A second text-only turn can include a hidden Python calculation before its answer.
  await gemini.evaluate(() => {
    document.querySelector('form').onsubmit = (event) => {
      event.preventDefault();
      const editor = document.querySelector('.ql-editor');
      const question = document.createElement('user-query');
      question.textContent = editor.innerText;
      editor.replaceChildren();
      document.querySelector('main').append(question);
      question.insertAdjacentHTML(
        'afterend',
        '<model-response><message-content><div class="markdown" aria-busy="false">' +
          '<response-element><code-block><div class="code-block" style="display:none">' +
          '<pre><code>print(54+27)</code></pre><pre><code class="code-result-container">81</code></pre>' +
          '</div></code-block></response-element></div></message-content>' +
          '<message-actions><copy-button><button>Copy</button></copy-button></message-actions></model-response>',
      );
    };
  });
  await panel.getByLabel('메시지', { exact: true }).fill('@Gemini 54+27');
  await panel.getByRole('button', { name: '보내기', exact: true }).click();
  await gemini.locator('.code-result-container').waitFor({ state: 'attached' });
  await panel.waitForTimeout(1100);
  assert.equal(await panel.getByRole('button', { name: /@Gemini 응답 중/ }).count(), 1);
  assert.equal(await panel.getByText(/print|81/).count(), 0);
  await gemini
    .locator('.markdown')
    .last()
    .evaluate((node) => {
      node.insertAdjacentHTML('beforeend', '<p>81</p>');
    });
  await panel.getByText('81', { exact: true }).waitFor();
  await panel.getByText('완료', { exact: true }).waitFor();
  assert.equal(await panel.getByText(/print/).count(), 0);
  assert(await panel.evaluate(async () => (await chrome.tabs.getCurrent()).active));
  console.log('PASS inactive tab completion, streaming and changed partial text');
} finally {
  await context.close();
}
