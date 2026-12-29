import { failureAdvice } from '@/shared/deliveryFailure';
import { answerLimit, answerOverflow } from '@/shared/textLimits';
import { isImage, type Attachment } from '@/shared/attachment';
import type { History } from './history';
import { memberNames } from '@/shared/memberNames';
import {
  nextPendingLength,
  debatePrompt,
  previewSharing,
  finishSpeech,
  splitSpeech,
  type Debate,
} from '@/features/chat/debate';
import {
  type TabReply,
  type TabRequest,
  labels,
  members,
  newChatRequired,
  parseMessage,
  type Member,
  type Room,
  type RoomCommand,
} from '@/shared/protocol';
import { accept, next, relayPrompt, start, type Turn } from '@/features/chat/turn';

export type ChatTab = {
  id?: number;
  waitsForStop?: boolean;
  supportsImages?: boolean;
  send: (message: TabRequest) => void;
};

type ChatCommand = Exclude<RoomCommand, { type: 'ping' | 'openTab' | 'revealStalledTab' }>;
type Peer = NonNullable<Room['peers'][string]>;
type Job = {
  questionId?: string;
  stage?: 'clicked' | 'posted';
  turn: Turn;
  delayed?: boolean;
  revealState?: 'pending' | 'shown';
  canReveal?: boolean;
  connection: ChatTab;
  row: Room['rows'][number];
  timer: ReturnType<typeof setTimeout>;
  attachmentCheck?: ReturnType<typeof setInterval>;
};

type AnswerGroup = {
  id: string;
  topic: string;
  hasAttachment: boolean;
  targets: Member[];
  completed: Map<Member, { text: string; connection: ChatTab }>;
};

export function createSession(publish: (room: Room) => void, save?: (history: History) => void) {
  const tabs = new Map<ChatTab, { member: Member; peer?: Peer }>();
  const jobs = new Map<Member, Job>();
  const state: Room = { peers: {}, rows: [], busy: false, active: [], notice: '' };
  // 같은 내용의 질문도 전송할 때마다 구분한다. 복구한 대화 기록으로는 제안을 만들지 않는다.
  let group: AnswerGroup | undefined;
  let debate: (Debate & { connections: Map<Member, ChatTab>; waiting?: Member }) | undefined;
  let lastAnswer = '';
  function restore(history: History) {
    clearSuggestion();
    state.rows = history.rows;
    state.latest = history.latest;
    lastAnswer = history.lastAnswer;
    // Never resume a pending send or infer completion from a partial answer.
    const interrupted = '연결이 끊겨 중단됐어요.';
    state.notice = history.busy ? interrupted : history.notice;
    for (const index of history.pending) {
      const row = state.rows[index];
      if (!row) continue;
      delete row.markdown;
      row.text = row.text ? `${row.text}\n(${interrupted})` : interrupted;
    }
  }

  function endDebate() {
    debate = undefined;
    delete state.progress;
    delete state.discussion;
  }

  function select(member: Member) {
    const busy = jobs.get(member)?.connection;
    if (busy) return busy;
    return (
      [...tabs].find(([, tab]) => tab.member === member && tab.peer?.ready)?.[0] ??
      [...tabs].find(([, tab]) => tab.member === member)?.[0]
    );
  }

  function clearSuggestion() {
    group = undefined;
    delete state.suggestion;
  }

  function comparison() {
    if (!group || jobs.size || debate || group.completed.size < 2) return;
    const { topic, targets, completed } = group;
    const speakers = targets.filter((member) => completed.has(member));
    const answers = [];
    for (const member of speakers) {
      const answer = completed.get(member);
      if (!answer || answer.connection !== select(member) || !available(member)) return;
      answers.push({ member, text: answer.text });
    }
    return { topic, speakers, answers };
  }

  function updateSuggestion() {
    if (!group) return;
    const proposal = comparison();
    if (!proposal) {
      delete state.suggestion;
      return;
    }
    if (state.suggestion) return;
    const names = memberNames(state.peers);
    state.suggestion = {
      id: group.id,
      speakers: proposal.speakers,
      hasAttachment: group.hasAttachment,
      sharing: previewSharing({ ...proposal, names, history: [] }),
    };
  }

  function stalledJob() {
    for (const [member, job] of jobs) {
      if (!job.delayed || job.revealState === 'shown' || !job.connection.waitsForStop) continue;
      if ((member === 'B' || member === 'C') && job.canReveal) return job;
    }
  }

  function refreshTarget(id: string) {
    const job = stalledJob();
    if (job?.turn.id === id) return job.connection.id;
  }

  function claimRefresh(id: string, tabId: number) {
    const job = stalledJob();
    if (!job || job.turn.id !== id || job.connection.id !== tabId || job.revealState) return;
    // Keep stalledTurnId stable so a failure waits for focus instead of immediately retrying.
    job.revealState = 'pending';
    return {
      confirm() {
        job.revealState = 'shown';
        if (jobs.get(job.turn.member) === job) render();
      },
      release() {
        delete job.revealState;
      },
    };
  }

  function appendRow(row: Room['rows'][number]) {
    // 다른 탭에서 답변이 늦게 도착해도 진행 중인 행은 유지한다.
    const pending = new Set([...jobs.values()].map((job) => job.row));
    const recent = state.rows.length - 23;
    state.rows = state.rows.filter((item, index) => index >= recent || pending.has(item));
    state.rows.push(row);
  }

  let streamUpdate: ReturnType<typeof setTimeout> | undefined;
  function render() {
    // 완료, 중단, 연결 변경은 예약된 스트리밍 갱신을 기다리지 않는다.
    clearTimeout(streamUpdate);
    streamUpdate = undefined;
    state.stalledTurnId = stalledJob()?.turn.id;
    state.active = [...jobs.keys()];
    state.delayedTabs = state.active.filter((member) => jobs.get(member)?.delayed);
    state.busy = jobs.size > 0 || Boolean(debate);
    state.peers = {};
    for (const member of members) {
      const connection = select(member);
      const peer = connection && tabs.get(connection)?.peer;
      if (peer) state.peers[member] = peer;
    }
    updateSuggestion();
    save?.({
      rows: state.rows,
      latest: state.latest,
      notice: state.notice,
      busy: state.busy,
      lastAnswer,
      pending: [...jobs.values()].map((job) => state.rows.indexOf(job.row)),
    });
    publish(state);
  }

  function stop(member: Member, message: string) {
    const job = jobs.get(member);
    if (!job) return;
    endDebate();
    jobs.delete(member);
    clearTimeout(job.timer);
    clearInterval(job.attachmentCheck);
    delete job.row.markdown;
    if (!job.turn.answer && job.row.text === '전송 확인 중이에요.') job.row.text = '';
    job.row.text = job.row.text ? `${job.row.text}\n(${message})` : message;
    state.notice = message;
    const tab = tabs.get(job.connection);
    if (tab) {
      if (job.connection.waitsForStop && tab.peer?.ready) {
        tab.peer = { ...tab.peer, ready: false, error: '중단 확인 중' };
      }
      job.connection.send({ type: 'cancel', id: job.turn.id });
    }
    render();
  }

  function available(member: Member) {
    const connection = select(member);
    return Boolean(connection && tabs.get(connection)?.peer?.ready && !jobs.has(member));
  }

  function idleTimeout(member: Member) {
    return setTimeout(() => {
      const job = jobs.get(member);
      if (!job?.connection.waitsForStop) return stop(member, '응답 시간 초과');
      let advice = failureAdvice.beforeClick;
      if (job.stage === 'clicked') advice = failureAdvice.unconfirmed;
      if (job.stage === 'posted' || job.turn.answer) advice = failureAdvice.responseTimeout;
      stop(member, `${job.row.name} ${advice}`);
    }, 120_000);
  }

  function run(turn: Turn, image?: Attachment, questionId?: string) {
    const member = turn.member;
    const connection = debate ? debate.connections.get(member) : select(member);
    const peer = connection && tabs.get(connection)?.peer;
    if (!connection || !peer?.ready || jobs.has(member)) {
      endDebate();
      state.notice = `@${memberNames(state.peers)[member]}에 이어서 보낼 수 없어요. 연결 상태를 확인해 주세요.`;
      render();
      return;
    }
    const row = { member, name: `@${memberNames(state.peers)[member]}`, text: '' };
    appendRow(row);
    const timer = idleTimeout(member);
    const job: Job = { row, turn, timer, connection, questionId };
    jobs.set(member, job);
    connection.send({
      type: 'start',
      id: turn.id,
      prompt: turn.prompt,
      ...(debate && { speech: true as const }),
      ...(image && { image }),
    });
    if (image && jobs.get(member) === job) {
      // Extension timers keep upload checks independent of background-page timer throttling.
      job.attachmentCheck = setInterval(() => {
        if (jobs.get(member) === job) connection.send({ type: 'checkAttachment', id: turn.id });
      }, 1000);
    }
    render();
  }

  function stopAll(message: string) {
    if (debate && !jobs.size) {
      endDebate();
      state.notice = message;
      render();
    }
    for (const member of jobs.keys()) stop(member, message);
  }

  function closeRoom() {
    clearSuggestion();
    stopAll('모든 채팅 화면을 닫아 중단했어요.');
  }

  function speak(member: Member) {
    const control = state.discussion;
    if (!debate || !control) return;
    if (control.paused) {
      debate.waiting = member;
      state.progress = `일시정지 중 (${debate.history.length}/${debate.speakers.length * 2}) 다음 발언은 ${debate.names[member]}`;
      render();
      return;
    }
    delete debate.waiting;
    control.closing = debate.history.length + 1 === debate.speakers.length * 2;
    control.pending = 0;
    state.progress = `토론 ${debate.history.length + 1}/${debate.speakers.length * 2}  ${debate.names[member]} 발언 중`;
    run(start(member, debatePrompt(debate, member), ''));
  }

  function finishJob(job: Job) {
    const { turn, row } = job;
    const { member } = turn;
    if (!turn.answer.trim()) return stop(member, '빈 응답');
    const speech = debate && finishSpeech(debate, member, turn.answer);
    if (debate && !speech) return stop(member, '빈 발언');
    clearTimeout(job.timer);
    clearInterval(job.attachmentCheck);
    jobs.delete(member);
    state.latest = { member, id: turn.id };
    lastAnswer = speech?.text ?? turn.answer;
    if (debate && speech) {
      row.text = speech.text;
      if (speech.next) {
        row.handoff = `${speech.recommended ? '추천' : '순서대로'} → ${debate.names[speech.next]}`;
        speak(speech.next);
      } else {
        state.notice = `토론 완료 ${debate.history.length}회 발언`;
        endDebate();
        render();
      }
      return;
    }
    if (group && group.id === job.questionId) {
      group.completed.set(member, { text: turn.answer, connection: job.connection });
    }
    const following = next(turn);
    if (following) run(following);
    else {
      if (!state.notice) state.notice = '완료';
      render();
    }
  }

  function connect(member: Member, connection: ChatTab) {
    tabs.set(connection, { member });
  }

  function disconnect(connection: ChatTab) {
    const tab = tabs.get(connection);
    if (!tab) return;
    tabs.delete(connection);
    if (group?.completed.get(tab.member)?.connection === connection) clearSuggestion();

    if (jobs.get(tab.member)?.connection === connection) stop(tab.member, '탭 연결 끊김');
    render();
  }

  function receive(connection: ChatTab, event: TabReply) {
    const tab = tabs.get(connection);
    if (!tab) return;
    const { member } = tab;
    const job = jobs.get(member);
    if (event.type === 'status') {
      tab.peer = { model: labels[event.model], ready: event.ready, error: event.error };
      if (
        event.error === newChatRequired &&
        group?.completed.get(member)?.connection === connection
      ) {
        clearSuggestion();
      }
      if (job?.connection === connection && !event.ready) stop(member, '탭 상태 변경');
      render();
      return;
    }
    if (!job || job.connection !== connection || !accept(job.turn, member, event.id)) return;
    const { turn, row } = job;
    if (event.type === 'tabDelay') {
      job.delayed = event.delayed;
      job.canReveal = event.canReveal;
      render();
      return;
    }
    if (event.type === 'progress') {
      clearInterval(job.attachmentCheck);
      job.stage = event.stage;
      if (event.stage === 'posted' && !turn.answer) {
        row.text = '';
        render();
      }
      return;
    }
    if (event.type === 'waiting') {
      if (!turn.answer) row.text = '전송 확인 중이에요.';
      render();
      return;
    }
    if (event.type === 'failed' && event.reason)
      return stop(member, `${row.name} ${failureAdvice[event.reason]}`);
    if (event.type === 'failed' && event.overflow) return stop(member, answerOverflow);
    if (event.type === 'failed')
      return stop(
        member,
        event.attachment
          ? '파일 첨부 실패. AI 탭에서 첨부 상태를 확인해 주세요.'
          : '탭에서 전송 또는 답변 확인 실패',
      );
    if (event.type === 'snapshot' || event.type === 'delta') {
      const text = event.type === 'snapshot' ? event.text : turn.answer + event.text;
      if (text.length > answerLimit) {
        row.text = text.slice(0, answerLimit);
        return stop(member, answerOverflow);
      }
      // 토론 발언에서는 다음 발언자 지시를 제거한 원문만 표시한다.
      const markdown = !debate && event.type === 'snapshot' ? event.markdown : undefined;
      if (text === turn.answer && markdown === row.markdown) return;
      const formatOnly = event.type === 'snapshot' && event.formatOnly;
      if (text !== turn.answer && !formatOnly) {
        clearTimeout(job.timer);
        job.timer = idleTimeout(member);
      }
      turn.answer = text;
      row.markdown = markdown;
      row.text = debate ? splitSpeech(text).text : text;
      // 한 번 갱신할 때 모든 채팅 화면과 세션 저장소에 대화가 복사된다.
      if (text.length < 4_096) render();
      else streamUpdate ??= setTimeout(render, 100);
      return;
    }
    finishJob(job);
  }

  function updateDiscussion(event: Extract<RoomCommand, { type: 'pause' | 'resume' | 'join' }>) {
    const control = state.discussion;
    if (!debate || !control || control.id !== event.id || control.closing) return false;
    if (event.type === 'join') {
      const pending = nextPendingLength(control.pending, event.message);
      if (pending === undefined) return false;
      const after = debate.history.length + (debate.waiting ? 0 : 1);
      (debate.comments ??= []).push({ after, text: event.message });
      control.pending = pending;
      appendRow({ name: '나', text: event.message });
    } else {
      control.paused = event.type === 'pause';
      if (!control.paused && debate.waiting) {
        speak(debate.waiting);
        return true;
      }
    }
    render();
    return true;
  }

  function startDiscussion({
    speakers,
    topic,
    answers,
  }: Pick<Debate, 'speakers' | 'topic' | 'answers'>) {
    const firstSpeaker = speakers[0];
    if (!firstSpeaker) return false;
    const connections = new Map<Member, ChatTab>();
    const names: Partial<Record<Member, string>> = {};
    for (const member of speakers) {
      const connection = select(member);
      const peer = connection && tabs.get(connection)?.peer;
      if (jobs.size > 0 || !connection || !peer?.ready) {
        state.notice = '토론 참여자의 연결 상태를 확인해 주세요.';
        render();
        return false;
      }
      connections.set(member, connection);
      names[member] = answers ? memberNames(state.peers)[member] : peer.model;
    }
    clearSuggestion();
    debate = { topic, speakers, names, history: [], connections, answers };
    state.discussion = {
      id: crypto.randomUUID(),
      paused: false,
      closing: false,
      pending: 0,
      participants: speakers.map((member) => names[member]).join(', '),
    };
    state.notice = '';
    appendRow({ name: '나', text: answers ? '이 답변으로 토론하기' : topic });
    speak(firstSpeaker);
    return true;
  }

  function ask(event: Extract<RoomCommand, { type: 'ask' }>) {
    const parsedMessage = parseMessage(event.message);
    if (!parsedMessage) return false;
    const { targets, prompt } = parsedMessage;
    if (event.image && targets.some((member) => !select(member)?.supportsImages)) {
      notify('파일은 실제 AI 웹 탭에만 보낼 수 있어요.');
      return false;
    }
    const rounds = event.rounds ?? (event.follow ? 1 : 0);
    if (event.share && event.share !== state.latest?.id) {
      state.notice = '직전 답변이 바뀌었어요. 다시 선택해 주세요.';
      render();
      return false;
    }
    const singlePartner = targets.length === 1 && (targets[0] === 'A' || targets[0] === 'B');
    const canAlternate = singlePartner && available('A') && available('B');
    if (!targets.every(available) || (rounds > 0 && !canAlternate)) {
      state.notice = '대상 탭의 연결 또는 응답 상태를 확인해 주세요.';
      render();
      return false;
    }
    state.notice = '';
    const names = memberNames(state.peers);
    appendRow({
      name: '나',
      text: [
        ...targets.map((id) => `@${names[id]}`),
        event.image ? `${isImage(event.image) ? '[이미지]' : '[파일]'} ${prompt}` : prompt,
      ].join(' '),
    });
    clearSuggestion();
    if (targets.length >= 2) {
      group = {
        id: crypto.randomUUID(),
        topic: prompt,
        hasAttachment: Boolean(event.image),
        targets,
        completed: new Map(),
      };
    }
    const question = event.share ? relayPrompt(lastAnswer, prompt) : prompt;
    for (const member of targets) {
      run(
        start(
          member,
          question,
          event.follow || '앞 답변의 핵심에 대해 다른 의견이나 보완점을 짧게 제시해 줘.',
          rounds,
        ),
        event.image,
        group?.id,
      );
    }
    return true;
  }

  // 초안은 워커가 요청을 접수한 뒤에만 비운다. AI 탭의 전송 결과는 턴별로 처리한다.
  function dispatch(event: ChatCommand): boolean {
    if (event.type === 'stop') {
      if (event.member) stop(event.member, '중단됨');
      else stopAll('중단됨');
      return true;
    }
    if (event.type === 'pause' || event.type === 'resume' || event.type === 'join') {
      return updateDiscussion(event);
    }
    if (debate) return false;
    if (event.type === 'dismissSuggestion' || event.type === 'discussAnswers') {
      if (event.id !== state.suggestion?.id) return false;
      if (event.type === 'dismissSuggestion') {
        clearSuggestion();
        render();
        return true;
      }
      const proposal = comparison();
      return proposal ? startDiscussion(proposal) : false;
    }
    if (event.type === 'debate') return startDiscussion(event);
    return ask(event);
  }

  function notify(message: string) {
    state.notice = message;
    render();
  }

  return {
    refreshTarget,
    claimRefresh,

    restore,
    connect,
    disconnect,
    receive,
    dispatch,
    stopAll,
    closeRoom,
    select,
    render,
    notify,
  };
}
