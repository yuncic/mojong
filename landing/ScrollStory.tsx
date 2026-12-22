import { Scenery } from './Scenery';
import { BrowserScene } from './BrowserScene';
import { chapters, ease, messages, progress, question } from './story';
import { duration, useScrollStory } from './useScrollStory';
import { friends, Vegetable } from './Vegetable';
import s from './Story.module.css';

function Garden({ time }: { time: number }) {
  const wide = time < 1 || time > 9.15;
  return (
    <div className={s.garden} aria-hidden="true">
      <Scenery />
      <div className={s.plants}>
        {friends.map((name, index) => {
          const start = 3.24 + index * 0.34;
          const drop = progress(time, start, start + 0.19);
          const growth = time < 1 ? 1 : progress(time, start + 0.17, start + 0.43);
          const bounce = 1 + 2.8 * Math.pow(growth - 1, 3) + 1.8 * Math.pow(growth - 1, 2);
          const speaking = messages.some(
            (line) => line.speaker === name && time >= line.at && time < line.at + 0.26,
          );
          return (
            <div key={name} className={s.plant} data-speaking={speaking}>
              <b>{name}</b>
              <div
                className={s.sprite}
                style={{ transform: `scale(${bounce}) rotate(${speaking ? -6 : 0}deg)` }}
              >
                <Vegetable name={name} />
              </div>
              {!wide && (
                <>
                  <span className={s.plus} style={{ opacity: 1 - drop }}>
                    +
                  </span>
                  <i
                    className={s.seed}
                    style={{
                      opacity: drop * (1 - growth),
                      transform: `translateY(${-650 * (1 - drop)}%) rotate(${drop * 240}deg)`,
                    }}
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Conversation({ time }: { time: number }) {
  const typing = progress(time, 5.03, 5.29);
  const mentions = Math.floor(progress(time, 4.54, 5.01) * 3);
  return (
    <div className={s.conversation} role="region" aria-label="예시 대화">
      <div className={s.thread}>
        {time < 4.58 && (
          <strong className={s.empty}>
            {time < 4.2 ? '누구와 이야기할까요?' : '모두 모였어요!'}
          </strong>
        )}
        {time >= 4.58 && time < 5.35 && (
          <div
            className={s.options}
            style={{ opacity: ease(time, 4.58, 4.78) * (1 - ease(time, 5.26, 5.35)) }}
          >
            {friends.map((name, i) => (
              <div key={name} data-selected={i < mentions}>
                <Vegetable name={name} />
                {name}
                <span>{i < mentions ? '✓' : ''}</span>
              </div>
            ))}
          </div>
        )}
        {messages.map(({ speaker, text, at }) => {
          const reveal = ease(time, at - 0.15, at);
          if (!reveal) return null;
          return (
            <div
              className={s.row}
              key={text}
              style={{ gridTemplateRows: `${reveal}fr`, opacity: reveal }}
            >
              <div>
                <div className={s.message} data-mine={speaker === '나'}>
                  {speaker !== '나' && (
                    <>
                      <Vegetable name={speaker} />
                      <strong>{speaker}</strong>
                    </>
                  )}
                  <span>{text}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className={s.composer}>
        <div>
          {time >= 4.57 && time < 5.35 ? (
            <>
              <strong>
                {mentions === 0
                  ? '@'
                  : friends
                      .slice(0, mentions)
                      .map((name) => `@${name}`)
                      .join(' ')}
              </strong>{' '}
              {question.slice(0, Math.ceil(typing * question.length))}
            </>
          ) : time >= 6.69 && time < 6.9 ? (
            '잠깐, 비가 온대! 실내에서 만 원씩만 쓰자.'
          ) : (
            '전체에게 보내기 또는 @로 선택'
          )}
        </div>
        <b>↑</b>
      </div>
    </div>
  );
}

function Caption({ time }: { time: number }) {
  const current = chapters.find(
    (chapter) => 'title' in chapter && time >= chapter.start && time < chapter.end,
  );
  if (!current || !('title' in current)) return null;
  return (
    <div key={current.id} className={s.caption}>
      <h2>{current.title}</h2>
      <p>{current.description}</p>
    </div>
  );
}

export function ScrollStory({ storeUrl }: { storeUrl: string }) {
  const { time, track, stage } = useScrollStory();
  const intro = 1 - ease(time, 0.02, 0.68);
  const panel = ease(time, 2.55, 3.14);
  const finish = ease(time, 8.65, 9.55);
  const active = chapters.reduce((best, item) =>
    Math.abs(item.at - time) < Math.abs(best.at - time) ? item : best,
  );
  return (
    <section ref={track} className={s.track} aria-label="모종 사용 방법">
      {chapters.map((item) => (
        <span
          key={item.id}
          className={s.anchor}
          id={item.id}
          style={{ top: `calc(var(--travel) * ${item.at / duration})` }}
        />
      ))}
      <div className={s.stage} ref={stage}>
        <div className={s.backdrop} style={{ opacity: 1 - intro - finish }} />
        <BrowserScene time={time} />
        <div
          className={s.room}
          style={{
            opacity: time < 1 ? Math.min(1, intro * 3) : panel,
            transform: `translateX(${(1 - panel) * (time > 1 ? 120 : 0)}%) scale(${time < 1 ? 0.12 + 0.88 * intro : 1})`,
            width: `calc(var(--width) + (100% - var(--width)) * ${intro + finish})`,
            height: `calc(var(--height) + (100% - var(--height)) * ${intro + finish})`,
            right: `calc(var(--right) * ${1 - intro - finish})`,
            bottom: `calc(var(--bottom) * ${1 - intro - finish})`,
          }}
        >
          <div
            style={{
              height: `${time < 1 ? 100 : 26 + 54 * (1 - ease(time, 4.24, 4.99)) + 74 * finish}%`,
            }}
          >
            <Garden time={time} />
          </div>
          <Conversation time={time} />
        </div>
        <Caption time={time} />
        <div
          className={s.welcome}
          style={{
            opacity: ease(intro, 0.6, 1),
            visibility: intro ? 'visible' : 'hidden',
            transform: `translateY(${(intro - 1) * 65}px)`,
          }}
        >
          <h1>
            내가 쓰는 AI를 <em>한자리에</em>
          </h1>
          <p>
            ChatGPT, Gemini, Claude와 <span>함께하는 그룹 채팅</span>
          </p>
        </div>
        <a
          href="#compare"
          className={s.scroll}
          style={{ opacity: intro, visibility: intro ? 'visible' : 'hidden' }}
        >
          스크롤해서 만나보기
          <span />
        </a>
        <div
          className={s.welcome}
          style={{ opacity: finish, visibility: finish ? 'visible' : 'hidden' }}
        >
          <h2>이제, 내 화단을 열어볼까요?</h2>
          <a className={s.install} href={storeUrl}>
            Chrome에 추가
          </a>
        </div>
        <nav aria-label="장면 이동" className={s.rail}>
          {chapters.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={active === item ? 'step' : undefined}
              aria-label={item.label}
            >
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
      </div>
    </section>
  );
}
