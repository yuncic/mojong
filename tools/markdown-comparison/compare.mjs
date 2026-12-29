import { build } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
mkdirSync('.output', { recursive: true });
const result = await build({
  configFile: false,
  logLevel: 'error',
  resolve: { alias: { '@': process.cwd() } },
  build: {
    write: false,
    lib: { entry: 'tools/markdown-comparison/entry.ts', name: 'experiment', formats: ['iife'] },
  },
});
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.HEADLESS_SHELL,
});
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: [result].flat()[0].output[0].code });
  const report = await page.evaluate(() => {
    const {
      chatgpt,
      gemini,
      claude,
      selectAnswer,
      relayPrompt,
      answerLimit,
      markdownLimit,
      promptLimit,
      messageLimit,
    } = window.measure;
    const sites = { chatgpt, gemini, claude };
    const table = (n, rich) =>
      '<table><tr><th>Vendor</th><th>Basic</th><th>Extra</th><th>Days</th></tr>' +
      Array.from(
        { length: n },
        (_, i) =>
          '<tr><td>' +
          ['A', 'B', 'C'][i % 3] +
          (rich ? ' | Seoul<br>East' : '') +
          '</td><td>' +
          (13 + 4 * i) +
          '</td><td>' +
          (23 - ((3 * i) % 20)) +
          '</td><td>' +
          (7 + i) +
          '</td></tr>',
      ).join('') +
      '</table>';
    const code =
      '<p>Old value: 94</p><pre><code>def price():\n    cost = 21\n    return cost</code></pre><p>cost = 68</p>';
    const fixtures = {
      plain: '<p>이번 주 금요일까지 견적을 보내 주세요.</p>',
      literal: '<p>**기호**와 #태그, file_name을 그대로 쓰세요.</p>',
      table: table(3, false),
      complex: table(3, true),
      code,
      link: '<p>세부 조건은 <a href="https://example.org/estimate/2026?item=12">견적서</a>를 참고하세요.</p>',
      mixed:
        '<h2>견적 비교</h2>' +
        table(5, false) +
        '<ul><li>추가 비용 확인</li><li>납기 확인</li></ul>' +
        code,
    };
    const bytes = (value) => new TextEncoder().encode(JSON.stringify(value)).byteLength;
    const samples = [];
    function read(site, html) {
      const root = document.createElement('div');
      root.innerHTML = html;
      document.body.replaceChildren(root);
      return sites[site].readResponse(root);
    }
    for (const site of Object.keys(sites))
      for (const [kind, html] of Object.entries(fixtures)) {
        const { text, markdown } = read(site, html);
        const selected = selectAnswer({ text, markdown });
        const content = selected.text;
        const instruction = '앞의 답변을 검토해 줘.';
        const before = relayPrompt(text, instruction),
          after = relayPrompt(content, instruction);
        const [member, name] = {
          chatgpt: ['A', '@ChatGPT'],
          gemini: ['B', '@Gemini'],
          claude: ['C', '@Claude'],
        }[site];
        const row = {
          member,
          name,
          text,
          markdown: markdown === text ? true : markdown || undefined,
        };
        const single = { member, name, ...selected };
        const history = (row, lastAnswer) => ({
          'chat.history': {
            rows: [{ name: '나', text: '견적을 비교해 줘.' }, row],
            latest: { id: '00000000-0000-4000-8000-000000000001', member },
            busy: false,
            notice: '',
            lastAnswer,
            pending: [],
          },
        });
        samples.push({
          records: [history(row, text), history(single, content)],
          site,
          kind,
          text,
          content,
          len: [text.length, content.length],
          prompt: [before.length, after.length],
          row: [bytes(row), bytes(single)],
          session: [bytes(history(row, text)), bytes(history(single, content))],
        });
      }
    const prompts = {};
    for (const field of ['text', 'content']) {
      const material = ['table', 'complex', 'code']
        .map((kind, index) => {
          const sample = samples.find((item) => item.kind === kind && item.site === 'gemini');
          return '자료' + (index + 1) + '\n' + sample[field];
        })
        .join('\n\n');
      prompts[field] = relayPrompt(
        material,
        '각 답만 순서대로 JSON 배열로 출력해줘. 자료1에서 B의 Extra, C의 Basic, Basic이 13인 업체의 첫 글자, 자료2에서 B의 Basic, A의 Days, Extra가 17인 업체의 첫 글자, 자료3의 코드 블록 내부에서 cost에 할당한 값, 코드 블록 내부의 비어 있지 않은 줄 수, 코드 블록의 마지막 줄(앞뒤 공백 제외).',
      );
    }
    const big = read('gemini', table(4300, false));
    const fallback = selectAnswer(big);
    if (fallback.text !== big.text || fallback.markdown) throw new Error('표 전문 대체 실패');
    return {
      fallbackPromptLength: relayPrompt(fallback.text, '가'.repeat(messageLimit)).length,
      samples,
      prompts,
      big: [
        big.text.length,
        big.markdown.length,
        relayPrompt(big.markdown, '가'.repeat(messageLimit)).length,
      ],
      answerLimit,
      markdownLimit,
      promptLimit,
    };
  });
  if (process.env.HEADLESS_CHROME) {
    const extension = resolve('.output/measure-storage');
    mkdirSync(extension, { recursive: true });
    writeFileSync(
      extension + '/manifest.json',
      JSON.stringify({
        manifest_version: 3,
        name: 'Local storage measurement',
        version: '1.0',
        permissions: ['storage'],
        background: { service_worker: 'worker.js' },
      }),
    );
    writeFileSync(extension + '/worker.js', 'chrome.runtime.onInstalled.addListener(()=>{});');
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      headless: true,
      executablePath: process.env.HEADLESS_CHROME,
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
    });
    try {
      const worker =
        context.serviceWorkers()[0] ??
        (await context.waitForEvent('serviceworker', { timeout: 6000 }));
      for (const sample of report.samples) {
        sample.chromeBytes = await worker.evaluate(async (records) => {
          const sizes = [];
          for (const record of records) {
            await chrome.storage.session.set(record);
            sizes.push(await chrome.storage.session.getBytesInUse('chat.history'));
          }
          return sizes;
        }, sample.records);
      }
    } finally {
      await context.close();
    }
  }
  for (const sample of report.samples) delete sample.records;
  for (const metric of ['len', 'prompt', 'row', 'session', 'chromeBytes']) {
    if (!report.samples[0][metric]) continue;
    console.log(
      metric,
      [0, 1].map((i) => report.samples.reduce((sum, item) => sum + item[metric][i], 0)),
    );
  }
  writeFileSync('.output/comparison.json', JSON.stringify(report, null, 2));
  console.log(
    report.big,
    report.samples.map((s) => [s.site, s.kind, ...s.len, ...s.session]),
  );
} finally {
  await browser.close();
}
