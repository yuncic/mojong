import { useEffect, useRef, useState } from 'react';
import { members, room, type Room } from '@/shared/protocol';
import type { Browser } from 'wxt/browser';
import mascot from '../../Img/mojong-mascot-peek.png';
import styles from './App.module.css';

export default function App() {
  const [state, setState] = useState<Room>({ peers: {}, rows: [], active: [], busy: false, notice: '' });
  const [message, setMessage] = useState('@A ');
  const [instruction, setInstruction] = useState(
    'What city is mentioned in the previous answer? Give only the city name.',
  );
  const [follow, setFollow] = useState(false);
  const port = useRef<Browser.runtime.Port | null>(null);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    function connect() {
      const connection = browser.runtime.connect({ name: 'panel' });
      port.current = connection;
      connection.onMessage.addListener((raw) => {
        const result = room.safeParse(raw);
        if (result.success) {
          setState(result.data);
        }
      });
      connection.onDisconnect.addListener(() => {
        if (!closed) {
          setState({ peers: {}, rows: [], active: [], busy: false, notice: '다시 연결 중' });
          timer = setTimeout(connect, 500);
        }
      });
    }
    void browser.storage.local.get('mention').then(({ mention }) => {
      if (mention === 'B') {
        setMessage('@B ');
      }
    });
    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      port.current?.disconnect();
    };
  }, []);
  useEffect(() => {
    log.current?.scrollTo(0, log.current.scrollHeight);
  }, [state.rows]);
  const valid = /^@[AB] +\S/.test(message);
  return (
    <main className={styles.panel}>
      <header>
        <img src={mascot} alt="빼꼼이" />
        <strong>mojong</strong>
        <small>연결 실험실</small>
      </header>
      <section>
        {members.map((m) => (
          <button
            key={m}
            disabled={state.busy}
            onClick={() => setMessage(`@${m} ${message.replace(/^@[AB] */, '')}`)}
          >
            <b>
              @{m} {state.peers[m]?.model}
            </b>
            <small>
              {state.peers[m]?.error ??
                (state.peers[m]?.ready
                  ? '중계 연결됨'
                  : state.peers[m]
                    ? '탭 열림 · 준비 중'
                    : '연결 대기')}
            </small>
          </button>
        ))}
      </section>
      <button disabled={state.busy} onClick={() => port.current?.postMessage({ type: 'open' })}>
        실험 탭 열기
      </button>
      <div role="log" ref={log}>
        {!state.rows.length && (
          <aside>
            <h2>누구에게 먼저 물어볼까?</h2>실험 탭 두 개를 열고 @A 또는 @B로 시작해 봐.
            <br />
            테스트 모드는 정해진 답을 보내고, 각 탭에서 실제 모델로 전환할 수 있어. 로그인은 필요
            없어.
          </aside>
        )}
        {state.rows.map((row, i) => (
          <article key={i} data-speaker={row.name[0]}>
            <b>{row.name}</b>
            <p>{row.text || (state.busy && i === state.rows.length - 1 ? '…' : '응답 없음')}</p>
          </article>
        ))}
      </div>
      <footer role="status">{state.busy ? '응답 중' : state.notice}</footer>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid || state.busy) {
            return;
          }
          port.current?.postMessage({ type: 'ask', message, follow: follow ? instruction : '' });
          void browser.storage.local.set({ mention: message[1] });
          setMessage(`${message.slice(0, 2)} `);
        }}
      >
        <label>
          <input
            type="checkbox"
            disabled={state.busy}
            checked={follow}
            onChange={(e) => setFollow(e.target.checked)}
          />{' '}
          첫 답변만 다른 탭에 전달해 한 번 더 질문하기
        </label>
        {follow && (
          <div>
            <small>후속 질문</small>
            <input
              aria-label="후속 질문"
              placeholder="후속 질문"
              value={instruction}
              disabled={state.busy}
              maxLength={240}
              onChange={(e) => setInstruction(e.target.value)}
            />
          </div>
        )}
        <div>
          <input
            aria-label="메시지"
            maxLength={512}
            disabled={state.busy}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          {state.busy ? (
            <button
              type="button"
              key="cancel"
              onClick={() => port.current?.postMessage({ type: 'stop' })}
            >
              중단
            </button>
          ) : (
            <button type="submit" key="send" disabled={!valid || (follow && !instruction.trim())}>
              보내기
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
