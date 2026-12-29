import { watchFailures } from './web/failures';
import { selectAnswer } from './web/answer';
import { answerLimit } from '@/shared/textLimits';
import type { Attachment } from '@/shared/attachment';
import { attachedPreview, hasAttachment, pasteAttachment } from './web/attachment';
import { watchHiddenTurn, recheckHiddenResponse } from './web/hiddenTurn';
import { fill, sendButton } from './composer';
import { composerPending, type TabReply, type TabRequest } from '@/shared/protocol';

import { siteFor } from './web/sites';
import { normalize, readEditor, stopButton, visible } from './web/dom';
import { waitForCancellation } from './web/cancellation';
import { draftWarning, trackConversation } from './web/conversation';

// 웹 답변은 완성 중인 본문 전체를 보낸다. delta는 로컬 테스트 탭에서만 사용한다.
type WebTabReply = Exclude<TabReply, { type: 'delta' }>;

type Job = {
  readFailure: ReturnType<typeof watchFailures>;
  id: string;
  prompt: string;
  attachment?: {
    timer: ReturnType<typeof setTimeout>;
    fileName: string;
    preview?: Element;
    stableSince?: number;
    startedAt: number;
    revealRequested?: boolean;
    check?: () => void;
  };
  phase: 'attaching' | 'filling' | 'ready' | 'clicked' | 'posted';
  filledAt?: number;
  text: string;
  markdown?: true;
  speech?: true;
  previousVisibleText?: string;

  sentFromPath?: string;
  firstDestination?: string;
  delayedCanReveal?: boolean;
  stopRecheck?: () => void;
  sawStop?: boolean;
  awaitingPaint?: boolean;
  hint?: ReturnType<typeof watchHiddenTurn>;
};

export function observeWebChat(
  emit: (event: WebTabReply) => void,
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
    if (editor && hasAttachment(site, editor)) return '탭에 첨부 파일 있음';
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
    clearTimeout(job.attachment?.timer);
    job.hint?.dispose();
    job.stopRecheck?.();
    active = undefined;
    prior = undefined;
    if (job.phase === 'attaching') {
      inspect();
      return;
    }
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
    const failure = job.readFailure();
    if (failure) {
      emit({ type: 'failed', id: job.id, reason: failure });
      cancel(job);
      return;
    }
    if (job.phase === 'attaching' || job.phase === 'filling') return;
    inspectSubmission(job, editor);
    // 탭이 지연된 뒤에야 주소가 바뀌거나 입력창이 비워지기도 한다.
    if (active === job && job.sentFromPath && job.delayedCanReveal !== undefined) {
      reportTabDelay(job, true);
    }
  }

  function inspectSubmission(job: Job, editor?: HTMLElement) {
    if (job.phase === 'clicked' || job.phase === 'posted') {
      // 새 채팅에서 대화 주소로 이동한 뒤 다른 대화를 열면 그 탭을 자동으로 표시하지 않는다.
      if (job.sentFromPath && location.pathname !== job.sentFromPath) {
        job.firstDestination ??= location.pathname;
      }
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
    if (job.phase !== 'posted') {
      if (!job.awaitingPaint) job.hint?.restart();
      emit({ type: 'progress', id: job.id, stage: 'posted' });
    }
    job.phase = 'posted';
    const response = conversation.findResponse(question);
    if (!response) return resetSettle();
    updateResponse(job, response);
  }

  function failAttachment(job: Job) {
    emit({ type: 'failed', id: job.id, attachment: true });
    cancel(job);
  }

  function requestAttachmentReveal(job: Job) {
    const attachment = job.attachment;
    if (model !== 'gemini' || !document.hidden || !attachment || attachment.revealRequested) return;
    if (Date.now() - attachment.startedAt < 10_000) return;
    attachment.revealRequested = true;
    emit({ type: 'tabDelay', id: job.id, delayed: true, canReveal: true });
  }

  function finishFilling(job: Job) {
    if (active !== job || job.phase !== 'filling' || job.filledAt === undefined) return;
    if (Date.now() - job.filledAt < 80) return;
    job.phase = 'ready';
    inspect();
  }

  function startFilling(job: Job, editor: HTMLElement) {
    job.phase = 'filling';
    fill(editor, job.prompt);
    job.filledAt = Date.now();
    setTimeout(() => finishFilling(job), 80);
    setTimeout(() => {
      if (active === job && job.phase !== 'posted') emit({ type: 'waiting', id: job.id });
    }, 4000);
  }

  function attach(job: Job, editor: HTMLElement, image: Attachment) {
    const deadline = Date.now() + 60_000;
    function check() {
      if (active !== job || !job.attachment) return;
      clearTimeout(job.attachment.timer);
      if (Date.now() >= deadline) return failAttachment(job);
      const current = visible(site.editor);
      if (job.phase !== 'attaching') {
        job.attachment.timer = setTimeout(check, 200);
        inspect();
        return;
      }
      if (current && normalize(readEditor(site, current))) return failAttachment(job);
      const preview = current && attachedPreview(site, current, job.attachment.fileName);
      if (preview !== job.attachment.preview) {
        job.attachment.preview = preview;
        job.attachment.stableSince = Date.now();
      }
      if (
        current &&
        preview &&
        job.attachment.stableSince &&
        Date.now() - job.attachment.stableSince >= 400
      ) {
        if (!conversation.canSubmit()) return failAttachment(job);
        startFilling(job, current);
      }
      job.attachment.timer = setTimeout(check, 200);
    }
    try {
      const fileName = pasteAttachment(site, editor, image);
      job.attachment = { fileName, startedAt: Date.now(), timer: setTimeout(check, 200), check };
    } catch {
      failAttachment(job);
    }
  }

  function submit(job: Job, editor: HTMLElement) {
    const draft = normalize(readEditor(site, editor));
    if (!job.attachment && hasAttachment(site, editor)) {
      emit({ type: 'failed', id: job.id, reason: 'unexpectedFile' });
      cancel(job);
      return;
    }
    if (!draft) return;
    if (draft !== normalize(job.prompt)) {
      clearTimeout(job.attachment?.timer);
      job.hint?.dispose();
      active = undefined;
      emit({ type: 'failed', id: job.id, reason: 'draftChanged' });
      inspect();
      return;
    }
    if (job.attachment) {
      if (
        !job.attachment.preview ||
        attachedPreview(site, editor, job.attachment.fileName) !== job.attachment.preview
      )
        return;
    }
    const send = sendButton(editor);
    if (!send) return;
    if (model === 'claude' || (model === 'gemini' && !job.attachment)) {
      job.sentFromPath = location.pathname;
      job.hint?.restart();
    }
    clearTimeout(job.attachment?.timer);
    job.attachment = undefined;
    job.phase = 'clicked';
    job.stopRecheck = recheckHiddenResponse(document, () => {
      if (active === job) inspect();
    });
    emit({ type: 'progress', id: job.id, stage: 'clicked' });
    send.click();
  }

  // 전환은 화면 갱신만 돕는다. 전송 확인에는 원래 질문과 그 뒤의 답변을 사용한다.
  function needsClaudeRefresh(job: Job, sentFrom: string) {
    const inChat = /^\/chat\/[^/]+$/.test(location.pathname);
    const openedChat = sentFrom === '/new' && inChat;
    if (!openedChat && sentFrom !== location.pathname) return false;
    if (!job.awaitingPaint && job.phase !== 'posted' && !openedChat) {
      if (!inChat || !conversation.canSubmit()) return false;
    }
    const editor = visible(site.editor);
    if (!editor) return Boolean(job.awaitingPaint);
    return !normalize(readEditor(site, editor)) && !hasAttachment(site, editor);
  }

  function needsGeminiRefresh(job: Job, sentFrom: string) {
    if (job.phase !== 'clicked') return false;
    const openedChat = sentFrom === '/app' && /^\/app\/[^/]+$/.test(location.pathname);
    if (!openedChat && (sentFrom !== location.pathname || !conversation.canSubmit())) return false;
    const editor = visible(site.editor);
    if (!editor || hasAttachment(site, editor)) return false;
    // Gemini는 전송을 눌러도 비활성 탭에 원문이 남을 수 있다. 다른 초안은 건드리지 않는다.
    const draft = normalize(readEditor(site, editor));
    return !draft || draft === normalize(job.prompt);
  }

  function needsTabRefresh(job: Job) {
    if (model === 'gemini' && job.attachment?.revealRequested) return true;
    if (!job.sentFromPath || job.text || stopButton()) return false;
    if (job.firstDestination && job.firstDestination !== location.pathname) return false;
    if (model === 'gemini') return needsGeminiRefresh(job, job.sentFromPath);
    return model === 'claude' && needsClaudeRefresh(job, job.sentFromPath);
  }

  function reportTabDelay(job: Job, delayed: boolean) {
    const canReveal = delayed && needsTabRefresh(job);
    if (delayed && job.delayedCanReveal === canReveal) return;
    job.delayedCanReveal = delayed ? canReveal : undefined;
    emit({ type: 'tabDelay', id: job.id, delayed, canReveal });
  }

  function updateResponse(job: Job, response: HTMLElement) {
    const content = site.readResponse(response);
    if (!content) return resetSettle();
    const { text, markdown } = selectAnswer(content, job.speech);
    const hasStop = Boolean(stopButton());
    if (!text) return resetSettle();
    if (text.length > answerLimit) {
      emit({ type: 'snapshot', id: job.id, text: text.slice(0, answerLimit) });
      emit({ type: 'failed', id: job.id, overflow: true });
      cancel(job);
      return;
    }
    // 서식만 바뀌어도 화면은 갱신하되 응답 제한 시간을 연장하지 않는다.
    const formatOnly = job.previousVisibleText === content.text;
    job.previousVisibleText = content.text;
    if (text !== job.text || markdown !== job.markdown) {
      resetSettle();
      job.hint?.restart();
      job.text = text;
      job.markdown = markdown;
      emit({
        type: 'snapshot',
        id: job.id,
        text,
        markdown,
        ...(formatOnly && { formatOnly: true as const }),
      });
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
    job.stopRecheck?.();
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
      'href',
      'start',
      'data-testid',
      'data-message-id',
      'hidden',
      'aria-hidden',
      'role',
      'style',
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
      if (event.type === 'checkAttachment') {
        const job = active;
        if (job?.id !== event.id || !job.attachment) return;
        requestAttachmentReveal(job);
        if (job.phase === 'attaching') job.attachment.check?.();
        else if (job.phase === 'filling') finishFilling(job);
        else if (job.phase === 'ready') inspect();
        return;
      }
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
        emit({
          type: 'failed',
          id: event.id,
          reason: !editor && visible('a[href*="/login"]') ? 'login' : 'notReady',
        });
        return;
      }

      clearDraftCheck();
      active = {
        readFailure: watchFailures(site),
        id: event.id,
        prompt: event.prompt,
        speech: event.speech,
        phase: event.image ? 'attaching' : 'filling',
        text: '',
      };
      active.hint = watchHiddenTurn(document, (delayed) => {
        if (active?.id !== event.id) return;
        reportTabDelay(active, delayed);
      });
      if (event.image) attach(active, editor, event.image);
      else startFilling(active, editor);
    },
    disconnect() {
      resetSettle();
      cancellation?.dispose();
      cancellation = undefined;
      clearTimeout(active?.attachment?.timer);
      active?.hint?.dispose();
      active?.stopRecheck?.();
      clearDraftCheck();
      observer.disconnect();
      document.removeEventListener('input', inspect);
      active = undefined;
    },
  };
}
