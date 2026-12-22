import { answerLimit } from '@/shared/textLimits';
import { z } from 'zod';
import { room } from '@/shared/protocol';

const key = 'chat.history';
const historySchema = room.pick({ rows: true, latest: true, notice: true, busy: true }).extend({
  // Keep the transcript even when the last speaker is no longer supported.
  latest: room.shape.latest.catch(undefined),
  lastAnswer: z.string().max(answerLimit),
  pending: z.array(z.number().int().nonnegative()),
});
export type History = z.infer<typeof historySchema>;

export async function readHistory() {
  const saved = await browser.storage.session.get(key);
  const parsed = historySchema.safeParse(saved[key]);
  if (!parsed.success) return;
  if (!parsed.data.latest) parsed.data.lastAnswer = '';
  return parsed.data;
}

// Keep one pending write even when streaming faster than storage can accept.
export function createHistoryWriter() {
  let pending: History | undefined;
  let writing = false;
  return async function save(history: History) {
    if (!history.rows.length) return;
    pending = history;
    if (writing) return;
    writing = true;
    try {
      while (pending) {
        const snapshot = pending;
        pending = undefined;
        await browser.storage.session.set({ [key]: snapshot });
      }
    } finally {
      writing = false;
    }
  };
}
