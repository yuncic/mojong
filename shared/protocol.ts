import { failureCodes } from './deliveryFailure';
import { messageLimit, followLimit, answerLimit, promptLimit } from './textLimits';
import { webMembers, webSites } from './webSites';
import { attachmentSchema } from './attachment';
import { z } from 'zod';

export const composerPending = '답변 완료, 입력창 준비 중';
export const newChatRequired = '새 채팅 필요';
export const members = webMembers;
export type Member = (typeof members)[number];
export const sites = {
  A: 'http://127.0.0.1:4177',
  B: 'http://127.0.0.1:4178',
};
export function identify(url?: string) {
  const page = url?.split(/[?#]/, 1)[0];
  const web = webMembers.find((m) => webSites[m] === page);
  if (web) return web;
  return (['A', 'B'] as const).find(
    (m) => url === `${sites[m]}/chat` || url === `${sites[m]}/demo`,
  );
}
const id = z.string().uuid();
const speakers = z
  .array(z.enum(members))
  .min(2)
  .max(members.length)
  .refine((group) => new Set(group).size === group.length);
const text = z.string().min(1).max(answerLimit);
// 본문은 text 하나다. 사용자 메시지와 일반 텍스트에는 표시 플래그가 없다.
const markdown = z.literal(true).optional();
export function parseMessage(message: string) {
  const match = /^(@[ABC](?: +@[ABC]){0,2}) +(?!@[A-Z](?: |$))(\S.*)$/s.exec(message.trim());
  if (!match) return;
  const targets = match[1]!.split(/ +/).map((token) => token[1] as Member);
  if (new Set(targets).size !== targets.length) return;
  return { targets, prompt: match[2]! };
}
const controls = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ping') }),
  z.object({ type: z.literal('revealStalledTab'), id, roomId: z.number().int().nonnegative() }),
  z.object({ type: z.literal('openTab'), member: z.enum(webMembers) }),
  z.object({ type: z.literal('pause'), id }),
  z.object({ type: z.literal('resume'), id }),
  z.object({ type: z.literal('discussAnswers'), id }),
  z.object({ type: z.literal('dismissSuggestion'), id }),
  z.object({ type: z.literal('stop'), member: z.enum(members).optional() }),
]);
const submission = z.discriminatedUnion('type', [
  z.object({ type: z.literal('join'), id, message: z.string().trim().min(1).max(messageLimit) }),
  z.object({
    type: z.literal('debate'),
    topic: z.string().trim().min(1).max(messageLimit),
    speakers,
  }),
  z.object({
    type: z.literal('ask'),
    image: attachmentSchema.optional(),
    message: z
      .string()
      .max(messageLimit + members.length * 3) // 본문과 대상별 내부 멘션(@A )
      .refine((value) => (parseMessage(value)?.prompt.length ?? Infinity) <= messageLimit),
    follow: z.string().trim().max(followLimit),
    rounds: z.number().int().min(0).max(6).optional(),
    share: id.optional(),
  }),
]);
export const command = z.discriminatedUnion('type', [...controls.options, ...submission.options]);
export type RoomCommand = z.infer<typeof command>;
export type ControlCommand = z.infer<typeof controls>;
export type SubmissionCommand = z.infer<typeof submission>;

// 접수 결과는 요청한 화면에만 보낸다. 대화방 상태에는 요청 ID나 첨부를 보관하지 않는다.
export const panelMessage = z.discriminatedUnion('type', [
  ...controls.options,
  z.object({ type: z.literal('submit'), requestId: id, command: submission }),
]);
export const submissionReceipt = z.object({
  type: z.literal('receipt'),
  requestId: id,
  accepted: z.boolean(),
});
export type SubmissionReceipt = z.infer<typeof submissionReceipt>;
export const request = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('start'),
    speech: z.literal(true).optional(),
    id,
    prompt: z.string().min(1).max(promptLimit),
    image: attachmentSchema.optional(),
  }),
  z.object({ type: z.literal('cancel'), id }),
  z.object({ type: z.literal('checkAttachment'), id }),
]);
export const reply = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('status'),
    model: z.enum(['fixture', 'qwen', 'smol', 'chatgpt', 'gemini', 'claude']),
    ready: z.boolean(),
    error: z.string().max(120).optional(),
  }),
  z.object({ type: z.literal('waiting'), id }),
  z.object({ type: z.literal('progress'), id, stage: z.enum(['clicked', 'posted']) }),
  z.object({
    type: z.literal('tabDelay'),
    id,
    delayed: z.boolean(),
    canReveal: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('snapshot'),
    id,
    text,
    markdown,
    formatOnly: z.literal(true).optional(),
  }),
  z.object({ type: z.literal('delta'), id, text }),

  z.object({ type: z.literal('done'), id }),
  z.object({
    type: z.literal('failed'),
    id,
    reason: z.enum(failureCodes).optional(),
    overflow: z.literal(true).optional(),
    attachment: z.literal(true).optional(),
  }),
]);
export type TabRequest = z.infer<typeof request>;
export type TabReply = z.infer<typeof reply>;
export const room = z.object({
  stalledTurnId: id.optional(),
  delayedTabs: z.array(z.enum(webMembers)).optional(),
  opening: z.array(z.enum(webMembers)).optional(),
  checkTab: z.array(z.enum(webMembers)).optional(),
  peers: z.record(
    z.string(),
    z.object({ model: z.string(), ready: z.boolean(), error: z.string().optional() }),
  ),
  rows: z.array(
    z.object({
      member: z.enum(members).optional(),
      name: z.string(),
      text: z.string(),
      markdown,
      handoff: z.string().optional(),
    }),
  ),
  progress: z.string().optional(),
  suggestion: z
    .object({
      id,
      speakers,
      sharing: z.enum(['full', 'conditional', 'excerpt']),
      hasAttachment: z.boolean(),
    })
    .optional(),
  discussion: z
    .object({
      id,
      paused: z.boolean(),
      closing: z.boolean(),
      pending: z.number(),
      participants: z.string(),
    })
    .optional(),
  active: z.array(z.enum(members)).default([]),
  latest: z.object({ id, member: z.enum(members) }).optional(),
  busy: z.boolean(),
  notice: z.string(),
});
export type Room = z.infer<typeof room>;
export const labels = {
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  claude: 'Claude',

  fixture: '테스트',
  qwen: 'Qwen2.5 0.5B',
  smol: 'SmolLM2 360M',
};
