import { fill, sendButton } from './composer';
import type { TabReply, TabRequest } from '@/shared/protocol';

import { siteFor } from './web/sites';
import { normalize, readEditor, stopButton, visible, type RowFilter } from './web/dom';
import { waitForCancellation } from './web/cancellation';
import { trackConversation } from './web/conversation';

type Job = {
  id: string;
  prompt: string;
  phase: 'filling' | 'ready' | 'clicked' | 'posted';
  text: string;
  rows?: RowFilter;
};

export function observeWebChat(emit: (event: TabReply) => void) {
  const site = siteFor(location.hostname);
  const conversation = trackConversation(site);
  const model = site.model;
  let blocked = false;
  let cancellation: ReturnType<typeof waitForCancellation> | undefined;
  let active: Job | undefined;
  function reason(editor?: HTMLElement) {
    if (blocked) return '새 채팅 필요';
    return conversation.reason(editor);
  }
  let prior: string | undefined;
  let settle: ReturnType<typeof setTimeout> | undefined;
  let stableText: string | undefined;
  function resetSettle() {
    clearTimeout(settle);
    settle = undefined;
    stableText = undefined;
  }
  function cancel(job: Job) {
    resetSettle();
    active = undefined;
    prior = undefined;
    if (job.phase === 'filling' || job.phase === 'ready') {
      const editor = visible(site.editor);
      blocked = false;
      if (editor && readEditor(site, editor).trim() === job.prompt.trim()) fill(editor, '');
      inspect();
      return;
    }
    emit({ type: 'status', model, ready: false, error: '중단 확인 중' });
    cancellation = waitForCancellation(
      site,
      () => {
        const question = conversation.findQuestion(job.prompt, job.rows, true);
        if (!question || conversation.hasLaterQuestion(question)) return;
        return { question, response: conversation.findResponse(question, job.rows) };
      },
      (turn) => {
        cancellation?.dispose();
        cancellation = undefined;
        if (turn) {
          conversation.rememberInterruption(turn.question, turn.response);
          blocked = false;
        }
        inspect();
      },
    );
    cancellation.inspect();
  }

  function inspect() {
    if (cancellation) return cancellation.inspect();
    const editor = visible(site.editor);
    const job = active;
    if (!job) {
      const error = reason(editor);
      if (prior !== error) {
        prior = error;
        emit({ type: 'status', model, ready: !error, error: error || undefined });
      }
      return;
    }
    if (job.phase === 'filling') return;
    const question = conversation.findQuestion(job.prompt, job.rows, job.phase !== 'ready');
    if (!question) {
      if (job.phase === 'ready' && editor && conversation.canSubmit()) submit(job, editor);
      return;
    }
    job.phase = 'posted';
    const response = conversation.findResponse(question, job.rows);
    if (response) updateResponse(job, response);
  }

  function submit(job: Job, editor: HTMLElement) {
    const draft = normalize(readEditor(site, editor));
    if (!draft) return;
    if (draft !== normalize(job.prompt)) {
      active = undefined;
      blocked = false;
      emit({ type: 'failed', id: job.id });
      inspect();
      return;
    }
    const send = sendButton(editor);
    if (!send) return;
    job.phase = 'clicked';
    send.click();
  }

  function updateResponse(job: Job, response: HTMLElement) {
    const text = response.innerText.trim();
    if (!text) return;
    if (text.length > 3500) {
      active = undefined;
      emit({ type: 'failed', id: job.id });
      return;
    }
    if (text !== job.text) {
      resetSettle();
      job.text = text;
      emit({ type: 'snapshot', id: job.id, text });
    }
    if (!site.hasCompleted(response) || stopButton()) {
      resetSettle();
      return;
    }
    if (site.settleDelay && stableText !== text) {
      if (settle) return;
      settle = setTimeout(() => {
        settle = undefined;
        if (active !== job) return;
        stableText = text;
        inspect();
      }, site.settleDelay);
      return;
    }
    resetSettle();
    active = undefined;
    conversation.remember(response);
    blocked = false;
    emit({ type: 'done', id: job.id });
    inspect();
  }

  const observer = new MutationObserver(inspect);
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [
      'id',
      'type',
      'title',
      'data-testid',
      'data-hatch-markdown-streaming',
      'data-message-id',
      'hidden',
      'disabled',
      'aria-disabled',
      'aria-label',
      'class',
    ],
  });
  document.addEventListener('input', inspect);
  inspect();
  return {
    receive(event: TabRequest) {
      if (event.type === 'cancel') {
        if (active?.id === event.id) cancel(active);
        else if (!active && !cancellation) {
          // Completion and cancellation can cross on the port.
          prior = undefined;
          inspect();
        }
        return;
      }
      const editor = visible(site.editor);
      if (!editor || active || reason(editor)) {
        emit({ type: 'failed', id: event.id });
        return;
      }

      blocked = true;
      active = { ...event, rows: site.captureRows?.(), phase: 'filling', text: '' };
      fill(editor, event.prompt);
      // Let the page process input and render its send control before clicking.
      setTimeout(() => {
        if (active?.id !== event.id) return;
        active.phase = 'ready';
        inspect();
      }, 80);
      setTimeout(() => {
        if (active?.id === event.id && active.phase !== 'posted') {
          emit({ type: 'waiting', id: event.id });
        }
      }, 4000);
    },
    disconnect() {
      resetSettle();
      cancellation?.dispose();
      cancellation = undefined;
      observer.disconnect();
      document.removeEventListener('input', inspect);
      active = undefined;
    },
  };
}
