import { trackConversation } from '@/adapters/web/conversation';
import { siteFor } from '@/adapters/web/sites';
import { observeWebChat } from '@/adapters/web-chat';
import { identify, request } from '@/shared/protocol';
import { observeChat } from '@/adapters/local-chat';

export default defineContentScript({
  matches: ['http://127.0.0.1/chat', 'http://127.0.0.1/demo'],
  main(ctx) {
    if (!identify(location.href)) return;
    const conversation =
      location.protocol === 'https:' ? trackConversation(siteFor(location.hostname)) : undefined;
    let dispose: (() => void) | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    ctx.onInvalidated(() => {
      clearTimeout(retry);
      dispose?.();
    });
    function connect() {
      if (ctx.isInvalid || !browser.runtime.id) return;
      const port = browser.runtime.connect({ name: 'lab' });
      const observe = location.protocol === 'https:' ? observeWebChat : observeChat;
      let closed = false;
      function close() {
        if (closed) return;
        closed = true;
        chat.disconnect();
        if (!ctx.isInvalid && browser.runtime.id) retry = setTimeout(connect, 1000);
      }
      dispose = close;
      port.onDisconnect.addListener(close);
      const chat = observe((event) => {
        if (closed || ctx.isInvalid) return;
        try {
          port.postMessage(event);
        } catch {
          queueMicrotask(close);
        }
      }, conversation);
      port.onMessage.addListener((raw) => {
        if (closed || ctx.isInvalid) return;
        const parsed = request.safeParse(raw);
        if (parsed.success) chat.receive(parsed.data);
      });
    }
    connect();
  },
});
