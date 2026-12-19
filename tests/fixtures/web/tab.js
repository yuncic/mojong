const first = location.port === '4177';
const name = first ? 'onnx-community/Qwen2.5-0.5B-Instruct' : 'HuggingFaceTB/SmolLM2-360M-Instruct';
const button = document.querySelector('button');
document.title = document.querySelector('h1').textContent = '모종 실험 탭 ' + (first ? 'A' : 'B');
button.textContent = name.split('/')[1] + ' 실행';
const status = document.querySelector('#status');
const send = (event) => window.postMessage(event, location.origin);
let info = { type: 'status', model: 'fixture', ready: true };

let worker, job;
const output = document.querySelector('#output');
function reset(message) {
  worker?.terminate();
  worker = undefined;
  info = { type: 'status', model: first ? 'qwen' : 'smol', ready: false, error: message };
  status.textContent = message;
  button.disabled = false;
  job = undefined;
  send(info);
}
button.onclick = () => {
  if (job || worker) {
    return;
  }
  button.disabled = true;
  info = { type: 'status', model: first ? 'qwen' : 'smol', ready: false };
  status.textContent = '브라우저에서 모델 불러오는 중';
  send(info);
  worker = new Worker('/model.js', { type: 'module' });
  worker.onerror = () => reset('모델 실행 실패');
  worker.onmessage = ({ data }) => {
    if (data.type === 'ready') {
      info.ready = true;
      status.textContent = '모델 준비됨';
      send(info);
      return;
    }
    if (data.type === 'failed' && !data.id) {
      reset('모델 로드 실패');
      return;
    }
    if (!job || job !== data.id) {
      return;
    }
    if (data.type === 'delta') {
      output.textContent += data.text;
    } else {
      job = undefined;
    }
    send(data);
  };
  worker.postMessage({ model: name });
};
window.addEventListener('message', async (e) => {
  if (e.origin !== location.origin || e.source !== window) {
    return;
  }
  const { id, type, prompt } = e.data ?? {};
  if (type === 'probe') {
    send(info);
    return;
  }
  if (type === 'cancel' && id && job === id) {
    job = undefined;
    if (worker) {
      reset('중단됨. 모델을 다시 실행해 주세요.');
    }
    return;
  }
  if (type !== 'start' || !info.ready || !id) {
    return;
  }
  if (job) {
    send({ type: 'failed', id });
    return;
  }
  job = id;
  document.querySelector('#input').textContent = prompt;
  output.textContent = '';
  if (worker) {
    worker.postMessage({ id, prompt });
    return;
  }
  const chunks = first
    ? ['테스트 A 답변', ' — ', prompt, ' 🌱']
    : ['테스트 B가 받은 답변\n', prompt.split('\n')[0]];
  for (const text of chunks) {
    await new Promise((resolve) => setTimeout(resolve, 180));
    if (job !== id) {
      break;
    }
    output.textContent += text;
    send({ type: 'delta', id, text });
  }
  if (job === id) {
    send({ type: 'done', id });
    job = undefined;
  }
  // Test duplicate completion and late delivery even on cancellation.
  send({ type: 'done', id });
  send({ type: 'delta', id, text: 'LATE' });
});
send(info);
