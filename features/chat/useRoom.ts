import { useEffect, useRef, useState } from 'react';
import type { Browser } from 'wxt/browser';
import { room, type RoomCommand, type Room } from '@/shared/protocol';

export function useRoom() {
  const [state, setState] = useState<Room>({
    peers: {},
    rows: [],
    active: [],
    busy: false,
    notice: '',
  });
  const [phase, setPhase] = useState<'connecting' | 'online' | 'offline'>('connecting');
  const port = useRef<Browser.runtime.Port | null>(null);
  useEffect(() => {
    let closed = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    let heartbeat: ReturnType<typeof setInterval>;
    function reconnect() {
      if (closed) return;
      clearTimeout(timer);
      clearInterval(heartbeat);
      const old = port.current;
      port.current = null;
      old?.disconnect();
      setState((prev) => ({ ...prev, active: [], busy: false, peers: {}, notice: '' }));
      if (++attempts >= 4) {
        setPhase('offline');
        return;
      }
      setPhase('connecting');
      timer = setTimeout(connect, 500 * attempts);
    }
    function connect() {
      try {
        const connection = browser.runtime.connect({ name: 'panel' });
        port.current = connection;
        timer = setTimeout(reconnect, 4000);
        connection.onMessage.addListener((raw) => {
          if (port.current !== connection) return;
          const result = room.safeParse(raw);
          if (!result.success) return;
          clearTimeout(timer);
          attempts = 0;
          setState(result.data);
          setPhase('online');
        });
        connection.onDisconnect.addListener(() => {
          if (port.current === connection) reconnect();
        });
        heartbeat = setInterval(() => {
          try {
            connection.postMessage({ type: 'ping' });
            timer = setTimeout(reconnect, 4000);
          } catch {
            reconnect();
          }
        }, 20000);
      } catch {
        reconnect();
      }
    }
    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      clearInterval(heartbeat);
      port.current?.disconnect();
      port.current = null;
    };
  }, []);
  useEffect(() => {
    const id = state.stalledTurnId;
    if (!id) return;
    let disposed = false;
    async function checkFocus() {
      if (document.hidden || !document.hasFocus()) return;
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      if (disposed || tab?.id === undefined || document.hidden || !document.hasFocus()) return;
      port.current?.postMessage({ type: 'revealStalledTab', id, roomId: tab.id });
    }
    function requestRefresh() {
      void checkFocus().catch(() => undefined);
    }
    requestRefresh();
    window.addEventListener('focus', requestRefresh);
    // 같은 창에서 모종 탭으로 돌아올 때 focus 없이 표시 상태만 바뀔 수 있다.
    document.addEventListener('visibilitychange', requestRefresh);
    return () => {
      disposed = true;
      window.removeEventListener('focus', requestRefresh);
      document.removeEventListener('visibilitychange', requestRefresh);
    };
  }, [state.stalledTurnId]);

  function send(command: RoomCommand) {
    if (!port.current || phase !== 'online') return false;
    port.current.postMessage(command);
    return true;
  }

  return { state, phase, send };
}
