import { z } from 'zod';

export const members = ['A', 'B'] as const;
export type Member = (typeof members)[number];
export const sites = {
  A: 'http://127.0.0.1:4177/mojong-lab',
  B: 'http://127.0.0.1:4178/mojong-lab',
};
const id = z.string().uuid();
const text = z.string().min(1).max(4096);
export const command = z.discriminatedUnion('type', [
  z.object({ type: z.literal('open') }),
  z.object({ type: z.literal('stop') }),
  z.object({
    type: z.literal('ask'),
    message: z
      .string()
      .max(512)
      .regex(/^@[AB] +\S/),
    follow: z.string().trim().max(240),
  }),
]);
export const request = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start'), id, prompt: text }),
  z.object({ type: z.literal('cancel'), id }),
]);
export const reply = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('status'),
    model: z.enum(['fixture', 'qwen', 'smol']),
    ready: z.boolean(),
    error: z.string().max(120).optional(),
  }),
  z.object({ type: z.literal('delta'), id, text }),
  z.object({ type: z.literal('done'), id }),
  z.object({ type: z.literal('failed'), id }),
]);
export const room = z.object({
  peers: z.record(
    z.string(),
    z.object({ model: z.string(), ready: z.boolean(), error: z.string().optional() }),
  ),
  rows: z.array(z.object({ name: z.string(), text: z.string() })),
  busy: z.boolean(),
  notice: z.string(),
});
export type Room = z.infer<typeof room>;
export const labels = { fixture: '테스트', qwen: 'Qwen2.5 0.5B', smol: 'SmolLM2 360M' };
