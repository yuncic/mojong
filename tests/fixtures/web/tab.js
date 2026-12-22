const demo = location.pathname === '/demo';
const qwen = location.port === '4177';
const title = demo ? '테스트' : qwen ? 'Qwen2.5 0.5B' : 'SmolLM2 360M';
document.title = document.querySelector('h1').textContent = title;
const status = document.querySelector('[role=status]');
const input = document.querySelector('textarea');
const send = document.querySelector('[type=submit]');
const stop = document.querySelector('[type=button]');
let worker;
let output;
let timer;
function ready(message) {
  status.textContent = message;
  input.disabled = false;
  stop.hidden = true;
  output = null;
}
function fail() {
  ready('오류');
  input.disabled = true;
}
function load() {
  worker = new Worker('/model.js', { type: 'module' });
  worker.onerror = fail;
  worker.onmessage = ({ data }) => {
    if (data.type === 'ready') ready('준비됨');
    if (data.type === 'failed') fail();
    if (data.type === 'delta' && output) output.append(data.text);
    if (data.type === 'done') ready('완료');
  };
  worker.postMessage({
    model: qwen ? 'onnx-community/Qwen2.5-0.5B-Instruct' : 'HuggingFaceTB/SmolLM2-360M-Instruct',
  });
}
function write(name, text) {
  const row = document.createElement('article');
  const author = document.createElement('b');
  author.textContent = name;
  const body = document.createElement('p');
  body.textContent = text;
  row.append(author, body);
  document.querySelector('[role=log]').append(row);
  return body;
}
input.oninput = () => {
  send.disabled = !input.value.trim();
};
document.querySelector('form').onsubmit = (e) => {
  e.preventDefault();
  if (send.disabled || input.disabled) return;
  const prompt = input.value;
  write('나', prompt);
  output = write(title, '');
  input.value = '';
  input.disabled = send.disabled = true;
  stop.hidden = false;
  status.textContent = '답변 중';
  if (demo) {
    const long = prompt.startsWith('긴 답변 테스트\n') || prompt === '응답 초과 테스트';
    output.append(long ? '응답' : '테스트 ');
    timer = setTimeout(() => {
      if (long) {
        output.append('나'.repeat(99_997), '끝');
        if (prompt === '응답 초과 테스트') output.append('!');
      } else output.append('답변 ' + prompt);
      ready('완료');
    }, 850);
  } else worker.postMessage({ prompt });
};
stop.onclick = () => {
  clearTimeout(timer);
  ready('중단됨');
  if (worker) {
    worker.terminate();
    input.disabled = true;
    load();
  }
};
if (demo) ready('준비됨');
else load();
