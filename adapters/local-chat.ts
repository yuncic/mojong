import { answerLimit } from '@/shared/textLimits';
import { labels, type TabRequest, type TabReply } from '@/shared/protocol';

export function observeChat(emit: (event: TabReply) => void) {
  const input = document.querySelector('textarea');
  const send = document.querySelector<HTMLButtonElement>('form button[type=submit]');
  const stop = document.querySelector<HTMLButtonElement>('form button[type=button]');
  const status = document.querySelector('[role=status]');
  const log = document.querySelector('[role=log]');
  const model = (Object.keys(labels) as (keyof typeof labels)[]).find(
    (key) => labels[key] === document.querySelector('h1')?.textContent,
  );
  let turn: { id: string; body: Element; sent: string } | undefined;
  let prior = '';
  function inspect() {
    if (!input || !send || !stop || !log || !model || !status) return;
    if (turn) {
      const { id, body, sent } = turn;
      const text = body.textContent ?? '';
      if (body !== log.querySelector('article:last-child p') || !text.startsWith(sent)) {
        turn = undefined;
        emit({ type: 'failed', id });
      } else {
        if (text.length > answerLimit) {
          emit({ type: 'snapshot', id, text: text.slice(0, answerLimit) });
          emit({ type: 'failed', id, overflow: true });
          cancel();
          return;
        }
        if (text.length > sent.length) {
          emit({ type: 'delta', id, text: text.slice(sent.length) });
          turn.sent = text;
        }
        if (!stop.hidden) return;
        turn = undefined;
        emit({ type: status.textContent === '완료' ? 'done' : 'failed', id });
      }
    }
    const ready = !input.disabled && stop.hidden && !input.value;
    const error = input.value
      ? '작성 중인 메시지 있음'
      : status.textContent === '오류'
        ? '모델 오류'
        : undefined;
    const key = String(ready) + error;
    if (key !== prior) {
      prior = key;
      emit({ type: 'status', ready, model, error });
    }
  }
  const observer = new MutationObserver(inspect);
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['disabled', 'hidden'],
  });
  input?.addEventListener('input', inspect);
  inspect();
  function cancel() {
    if (turn && turn.body === log?.querySelector('article:last-child p') && stop && !stop.hidden)
      stop.click();
    turn = undefined;
  }
  return {
    receive(event: TabRequest) {
      if (event.type === 'checkAttachment') return;
      if (event.type === 'cancel') {
        if (turn?.id === event.id) cancel();
        return;
      }
      const { id, prompt } = event;
      if (!input || input.value || input.disabled || !stop?.hidden || !send || !log || turn) {
        emit({ type: 'failed', id });
        return;
      }
      const count = log.children.length;
      input.removeEventListener('input', inspect);
      input.value = prompt;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.addEventListener('input', inspect);
      send.click();
      const body = log.querySelector('article:last-child p');
      if (
        !body ||
        log.children.length !== count + 2 ||
        log.children[count]?.querySelector('p')?.textContent !== prompt
      ) {
        emit({ type: 'failed', id });
        return;
      }
      turn = { id, body, sent: '' };
      inspect();
    },
    disconnect() {
      observer.disconnect();
      input?.removeEventListener('input', inspect);
      cancel();
    },
  };
}
