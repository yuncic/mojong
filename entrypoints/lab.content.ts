import { reply, request, sites } from '@/shared/protocol';

export default defineContentScript({
  matches: ['http://127.0.0.1/mojong-lab'],
  main() {
    if (!Object.values(sites).includes(location.href)) {
      return;
    }
    function connect() {
      const port = browser.runtime.connect({ name: 'lab' });
      const receive = (e: MessageEvent) => {
        if (e.source !== window || e.origin !== location.origin) {
          return;
        }
        const parsed = reply.safeParse(e.data);
        if (parsed.success) {
          port.postMessage(parsed.data);
        }
      };
      window.addEventListener('message', receive);
      port.onMessage.addListener((raw) => {
        const parsed = request.safeParse(raw);
        if (parsed.success) {
          window.postMessage(parsed.data, location.origin);
        }
      });
      port.onDisconnect.addListener(() => {
        window.removeEventListener('message', receive);
        if (browser.runtime.id) {
          setTimeout(connect, 1000);
        }
      });
      window.postMessage({ type: 'probe' }, location.origin);
    }
    connect();
  },
});
