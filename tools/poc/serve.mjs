import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname } from 'node:path';
const routes = new Map([
  ['/demo', 'tests/fixtures/web/index.html'],
  ['/chat', 'tests/fixtures/web/index.html'],
  ['/model.js', 'tests/fixtures/web/model.js'],
  ['/tab.js', 'tests/fixtures/web/tab.js'],
]);
for (const name of [
  'transformers.min.js',
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
]) {
  routes.set('/' + name, 'node_modules/@huggingface/transformers/dist/' + name);
}
for (const model of [
  'onnx-community/Qwen2.5-0.5B-Instruct',
  'HuggingFaceTB/SmolLM2-360M-Instruct',
]) {
  for (const file of [
    'config.json',
    'generation_config.json',
    'tokenizer_config.json',
    'tokenizer.json',
    'onnx/model_q4.onnx',
  ]) {
    routes.set('/models/' + model + '/' + file, '.poc-models/' + model + '/' + file);
  }
}
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript',
  '.js': 'text/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
};
export function serve(port) {
  const server = createServer((req, res) => {
    if (req.url === '/favicon.ico') {
      res.writeHead(204).end();
      return;
    }
    const file = routes.get(req.url);
    if (
      !file ||
      req.headers.host !== '127.0.0.1:' + port ||
      req.method !== 'GET' ||
      !statSync(file, { throwIfNoEntry: false })
    ) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
      'Content-Length': statSync(file).size,
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Frame-Options': 'DENY',
    });
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) =>
    server.once('error', reject).listen(port, '127.0.0.1', () => resolve(server)),
  );
}
if (import.meta.main) {
  for (const port of [4177, 4178]) {
    await serve(port);
    console.log('http://127.0.0.1:' + port + '/chat');
  }
}
