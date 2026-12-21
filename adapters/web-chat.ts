import { watchHiddenTurn } from './web/hiddenTurn';
import { fill, sendButton } from './composer';
import { composerPending, type TabReply, type TabRequest } from '@/shared/protocol';

import { siteFor } from './web/sites';
import { normalize, readEditor, stopButton, visible } from './web/dom';
import { waitForCancellation } from './web/cancellation';
import { draftWarning, trackConversation } from './web/conversation';

type Job = {
  id: string;
  prompt: string;
  phase: 'filling' | 'ready' | 'clicked' | 'posted';
  text: string;

  sawStop?: boolean;
  awaitingPaint?: boolean;
  hint?: ReturnType<typeof watchHiddenTurn>;
};

export function observeWebChat(
  emit: (event: TabReply) => void,
  conversation = trackConversation(siteFor(location.hostname)),
) {
  const site = siteFor(location.hostname);

  const model = site.model;
  let cancellation: ReturnType<typeof waitForCancellation> | undefined;
  let active: Job | undefined;
  let waitingForComposer = false;
  function reason(editor?: HTMLElement) {
    if (cancellation) return '중단 확인 중';
    if (stopButton()) return waitingForComposer ? composerPending : '응답 진행 중';
    waitingForComposer = false;
    return conversation.reason(editor);
  }
  let prior: string | undefined;
  let draftTimer: ReturnType<typeof setTimeout> | undefined;
  function clearDraftCheck() {
    clearTimeout(draftTimer);
    draftTimer = undefined;
  }

  function checkSilentClear(editor: HTMLElement | undefined, error: string) {
    // A site can clear textarea.value without an input event or DOM mutation.
    if (!(editor instanceof HTMLTextAreaElement) || error !== draftWarning) {
      clearDraftCheck();
      return;
    }
    if (draftTimer !== undefined) return;
    draftTimer = setTimeout(() => {
      draftTimer = undefined;
      if (!editor.isConnected || !editor.value.trim()) inspect();
      else checkSilentClear(editor, error);
    }, 1000);
  }

  let settle: ReturnType<typeof setTimeout> | undefined;
  let candidate: { response: HTMLElement; delay: number } | undefined;
  function resetSettle() {
    clearTimeout(settle);
    settle = undefined;
    candidate = undefined;
  }
  function cancel(job: Job) {
    resetSettle();
    job.hint?.dispose();
    active = undefined;
    prior = undefined;
    if (job.phase === 'filling' || job.phase === 'ready') {
      const editor = visible(site.editor);
      if (editor && readEditor(site, editor).trim() === job.prompt.trim()) fill(editor, '');
      inspect();
      return;
    }
    emit({ type: 'status', model, ready: false, error: '중단 확인 중' });
    cancellation = waitForCancellation(
      site,
      () => {
        const question = conversation.findQuestion(job.prompt);
        if (!question || conversation.hasLaterQuestion(question)) return;
        return { question, response: conversation.findResponse(question) };
      },
      (turn) => {
        cancellation?.dispose();
        cancellation = undefined;
        if (turn) {
          conversation.rememberInterruption(turn.question, turn.response);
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
      checkSilentClear(editor, error);
      if (prior !== error) {
        prior = error;
        emit({ type: 'status', model, ready: !error, error: error || undefined });
      }
      return;
    }
    if (job.phase === 'filling') return;
    if (job.phase === 'clicked' || job.phase === 'posted') {
      const generating = Boolean(stopButton());
      if (generating) job.sawStop = true;
      // Claude can finish its first turn without mounting either message.
      if (model === 'claude' && job.sawStop) {
        if (!generating && !job.awaitingPaint) {
          job.awaitingPaint = true;
          job.hint?.schedule(2000);
        } else if (generating && job.awaitingPaint) {
          job.awaitingPaint = false;
          job.hint?.restart();
        }
      }
    }
    const question = conversation.findQuestion(job.prompt);
    if (!question) {
      resetSettle();
      if (job.phase === 'ready' && editor && conversation.canSubmit()) submit(job, editor);
      return;
    }
    if (job.phase !== 'posted') job.hint?.restart();
    job.phase = 'posted';
    const response = conversation.findResponse(question);
    if (!response) return resetSettle();
    updateResponse(job, response);
  }

  function submit(job: Job, editor: HTMLElement) {
    const draft = normalize(readEditor(site, editor));
    if (!draft) return;
    if (draft !== normalize(job.prompt)) {
      job.hint?.dispose();
      active = undefined;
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
    const content = site.readResponse ? site.readResponse(response) : response.innerText;
    const text = content?.trim();
    const hasStop = Boolean(stopButton());
    if (!text) return resetSettle();
    if (text.length > 3500) {
      emit({ type: 'failed', id: job.id });
      cancel(job);
      return;
    }
    if (text !== job.text) {
      resetSettle();
      job.hint?.restart();
      job.text = text;
      emit({ type: 'snapshot', id: job.id, text });
    }
    let delay = site.settleDelay ?? 0;
    if (hasStop || !site.hasCompleted(response)) {
      const fallback =
        document.hidden && job.sawStop
          ? site.hiddenCompletionDelay?.(response, hasStop)
          : undefined;
      if (fallback === undefined) return resetSettle();
      delay = fallback;
    }
    if (candidate?.response !== response || candidate.delay !== delay) {
      resetSettle();
      if (delay > 0) {
        candidate = { response, delay };
        settle = setTimeout(() => {
          settle = undefined;
          if (active === job) inspect();
        }, delay);
        return;
      }
    }
    if (settle !== undefined) return;
    resetSettle();
    job.hint?.dispose();
    active = undefined;
    waitingForComposer = hasStop;
    conversation.remember(response);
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

      'data-message-id',
      'hidden',
      'disabled',
      'aria-disabled',
      'aria-busy',
      'aria-label',
      'class',
      'fonticon',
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

      clearDraftCheck();
      active = { ...event, phase: 'filling', text: '' };
      active.hint = watchHiddenTurn(document, (delayed) => {
        const canReveal =
          model === 'claude' && delayed && active?.awaitingPaint === true && !stopButton();
        emit({ type: 'tabDelay', id: event.id, delayed, canReveal });
      });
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
      active?.hint?.dispose();
      clearDraftCheck();
      observer.disconnect();
      document.removeEventListener('input', inspect);
      active = undefined;
    },
  };
}
