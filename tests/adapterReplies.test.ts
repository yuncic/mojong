import { expectTypeOf, test } from 'vitest';
import type { observeChat } from '@/adapters/local-chat';
import type { observeWebChat } from '@/adapters/web-chat';

type WebEmit = Parameters<typeof observeWebChat>[0];
type LocalEmit = Parameters<typeof observeChat>[0];

test('웹 어댑터는 서식이 있는 snapshot을 보내고 delta는 로컬에서만 보낸다', () => {
  const id = crypto.randomUUID();
  const text = '견적';
  expectTypeOf<WebEmit>().parameter(0).extract<{ type: 'delta' }>().toBeNever();
  expectTypeOf<WebEmit>().toBeCallableWith({
    type: 'snapshot',
    id,
    text: '**견적**',
    markdown: true,
  });
  expectTypeOf<LocalEmit>().toBeCallableWith({ type: 'delta', id, text });
});
