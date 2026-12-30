import { lazy, Suspense } from 'react';
import { FiFileText, FiMousePointer, FiPaperclip, FiMessageSquare } from 'react-icons/fi';
import { currentTurn, ease, exampleCode, fileName, messages, offers, question } from './story';
import { Vegetable, type Friend } from './Vegetable';
import styles from './Conversation.module.css';

const CodeBlock = lazy(async () => ({
  default: (await import('../features/chat/CodeBlock')).CodeBlock,
}));

function Attachment({ time }: { time: number }) {
  const drop = ease(time, 4.57, 5.08);
  const confirm = ease(time, 5.22, 5.4);
  return (
    <>
      <div
        className={styles.drop}
        style={{
          transform: `translate(${(drop - 1) * 36}%, ${(drop - 1) * 80}%) rotate(${(drop - 1) * 12}deg)`,
          opacity: drop,
        }}
      >
        <FiFileText aria-hidden="true" />
        <div>
          {fileName}
          <small>PDF</small>
        </div>
        <FiMousePointer aria-hidden="true" style={{ opacity: 1 - confirm }} />
      </div>
      <strong className={styles.question}>{question}</strong>
      <div className={styles.confirm} style={{ opacity: confirm }}>
        연결된 AI 전체(ChatGPT, Gemini, Claude)에 파일과 질문을 보낼까요?
        <a href="#answers">확인</a>
      </div>
    </>
  );
}

function Author({ name }: { name: Friend }) {
  return (
    <span className={styles.author}>
      <Vegetable name={name} />
      {name}
    </span>
  );
}

const recommendations = [
  ['ChatGPT', '최저가 한빛'],
  ['Gemini', '최단 납기 다온'],
  ['Claude', '최장 지원 새봄'],
] as const;

function Comparison({ time }: { time: number }) {
  return (
    <>
      <table className={styles.table}>
        <caption>
          <FiPaperclip aria-hidden="true" /> {fileName}
        </caption>
        <thead>
          <tr>
            <th>업체</th>
            <th>견적</th>
            <th>납기</th>
            <th>무상 지원</th>
          </tr>
        </thead>
        <tbody>
          {offers.map(({ name, price, weeks, support }, index) => (
            <tr
              key={name}
              style={{ opacity: ease(time, 5.82 + index * 0.08, 5.96 + index * 0.08) }}
            >
              <th scope="row">{name}</th>
              <td>{price}만 원</td>
              <td>{weeks}주</td>
              <td>{support}개월</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.picks}>
        {recommendations.map(([name, reason], index) => (
          <div key={name} style={{ opacity: ease(time, 6.11 + index * 0.2, 6.31 + index * 0.2) }}>
            <Author name={name} />
            {reason}
          </div>
        ))}
      </div>
      {time >= 6.71 && (
        <a className={styles.debate} href="#opening">
          <FiMessageSquare aria-hidden="true" />이 답변으로 토론하기
        </a>
      )}
    </>
  );
}

function Discussion({ time }: { time: number }) {
  const turn = currentTurn(time);
  if (!turn) return null;
  const index = messages.indexOf(turn);
  const next = messages[index + 1];
  const recommended = messages.slice(index + 1).find((message) => message.speaker !== '나');
  const visible = messages.slice(Math.max(0, index - 2), index + 1);
  return (
    <div className={styles.discussion}>
      <div className={styles.thread}>
        {visible.map(({ id, at, speaker, text }) => {
          const reveal = ease(time, at - 0.28, at - 0.06);
          return (
            <div
              className={styles.row}
              key={id}
              style={{ gridTemplateRows: `${reveal}fr`, opacity: reveal }}
            >
              <div className={styles.line}>
                {speaker !== '나' && <Author name={speaker} />}
                <span className={speaker === '나' ? styles.mine : styles.reply}>{text}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className={styles.handoff}>
        {turn.speaker !== '나' && recommended && <strong>추천 → {recommended.speaker}</strong>}
        {next ? (
          <a href={`#${next.id}`}>
            {next.speaker === '나' ? '끼어들기' : `${next.speaker} 답변 보기`}
          </a>
        ) : (
          <strong>토론 완료</strong>
        )}
      </div>
    </div>
  );
}

export function Conversation({ time }: { time: number }) {
  return (
    <div className={styles.chat} role="region" aria-label="예시 대화">
      <div className={styles.content}>
        {time < 4.57 ? (
          <strong className={styles.empty}>
            {time < 4.2 ? '누구와 이야기할까요?' : '모두 모였어요!'}
          </strong>
        ) : time < 5.82 ? (
          <Attachment time={time} />
        ) : time < 7.36 ? (
          <Comparison time={time} />
        ) : time < 12.05 ? (
          <Discussion time={time} />
        ) : (
          time < 13.5 && (
            <div className={styles.code}>
              <Author name="ChatGPT" />
              <Suspense fallback="코드 불러오는 중">
                <CodeBlock language="python" code={exampleCode} />
              </Suspense>
            </div>
          )
        )}
      </div>
      {time < 4.57 && (
        <div className={styles.composer}>
          <FiPaperclip aria-hidden="true" />
          전체에게 보내기 또는 @로 선택 <span>토론시키기</span>
        </div>
      )}
    </div>
  );
}
