import { Conversation } from './Conversation';
import { Scenery } from './Scenery';
import { BrowserScene } from './BrowserScene';
import { chapters, ease, currentTurn, stops, progress } from './story';
import { duration, useScrollStory } from './useScrollStory';
import { friends, Vegetable } from './Vegetable';
import s from './Story.module.css';

function Garden({ time }: { time: number }) {
  const speaker = time < 12.05 ? currentTurn(time)?.speaker : undefined;
  const wide = time < 1 || time > 13.65;
  return (
    <div className={s.garden} aria-hidden="true">
      <Scenery />
      <div className={s.plants}>
        {friends.map((name, index) => {
          const start = 3.24 + index * 0.34;
          const drop = progress(time, start, start + 0.19);
          const growth = time < 1 ? 1 : progress(time, start + 0.17, start + 0.43);
          const bounce = 1 + 2.8 * Math.pow(growth - 1, 3) + 1.8 * Math.pow(growth - 1, 2);
          const speaking = speaker === name;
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
  const finish = ease(time, 13.4, 14.1);
  const active = chapters.reduce((best, item) =>
    Math.abs(item.at - time) < Math.abs(best.at - time) ? item : best,
  );
  return (
    <section ref={track} className={s.track} aria-label="모종 사용 방법">
      {stops.map((item) => (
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
              height: `${time < 1 ? 100 : 23 + 57 * (1 - ease(time, 4.24, 4.99)) + 77 * finish}%`,
            }}
          >
            <Garden time={time} />
          </div>
          {time >= 1 && finish < 1 && <Conversation time={time} />}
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
            ChatGPT, Gemini, Claude의 답변을 <span>한곳에서 비교하고 토론해요.</span>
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
