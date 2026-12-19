import { useEffect, useRef, useState } from 'react';
import { friends, Vegetable, type Friend } from './Vegetable';
import s from './Demo.module.css';

import { dialogue, guideFor, questionStep, lastStep } from './story';
// 한 단계씩 스크롤해도, 버튼으로 건너뛰어도 같은 장면을 보여준다.
function useStory() {
  const section = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const measure = () => {
      const box = section.current!.getBoundingClientRect();
      const distance = Math.max(1, box.height - window.innerHeight);
      setStep(Math.min(lastStep, Math.max(0, Math.round((-box.top / distance) * lastStep))));
    };
    measure();
    window.addEventListener('scroll', measure);
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, []);
  function goTo(next: number) {
    const box = section.current!.getBoundingClientRect();
    window.scrollTo({
      top: window.scrollY + box.top + ((box.height - window.innerHeight) * next) / lastStep,
      behavior: 'instant',
    });
  }
  return { section, step, goTo };
}

function Conversation({ step }: { step: number }) {
  const count = Math.max(0, step - questionStep);
  const history = dialogue.slice(0, count);
  return (
    <div className={s.messages} aria-live="polite" aria-label="예시 대화">
      {count === 0 && (
        <p>
          {step === questionStep
            ? '초대 완료! 아래 질문을 보내 보세요.'
            : '화단의 + 버튼으로 AI를 초대해 보세요.'}
        </p>
      )}
      {history.slice(-3).map(({ speaker, text }) => (
        <div key={text} className={speaker === '나' ? s.mine : undefined}>
          <strong>{speaker}</strong>
          {text}
        </div>
      ))}
    </div>
  );
}
export function GardenDemo() {
  const { section, step, goTo } = useStory();
  const [order, setOrder] = useState<readonly Friend[]>(friends);
  const guide = guideFor(step, order[step]);
  const done = step === lastStep;
  function invite(name: Friend) {
    const next = order.filter((friend) => friend !== name);
    next.splice(step, 0, name);
    setOrder(next);
    goTo(step + 1);
  }
  function advance() {
    if (done) setOrder(friends);
    goTo(done ? 0 : step + 1);
  }
  return (
    <section id="demo" className={s.story} ref={section} aria-label="모종 사용 방법">
      <div className={s.stage}>
        <div className={s.guide}>
          <small>
            모종 체험하기 {step + 1} / {lastStep + 1}
          </small>
          <h2>{guide.title}</h2>
          <p>{guide.description}</p>
          <button onClick={advance}>{guide.button}</button>
        </div>
        <div className={s.room}>
          <div className={s.title}>
            모종 그룹 채팅 <span>{Math.min(friends.length, step)}명 참여 중</span>
          </div>
          <div className={s.bed}>
            {friends.map((name) => (
              <div className={s.slot} key={name}>
                {order.indexOf(name) < step ? (
                  <Vegetable name={name} />
                ) : (
                  <button
                    onClick={() => invite(name)}
                    aria-label={`${name} 추가`}
                    data-next={order[step] === name}
                  >
                    +
                    {order[step] === name && (
                      <svg className={s.pointer} aria-hidden="true" viewBox="0 0 36 40">
                        <path
                          d="M3 3L32 22L20 24L14 36Z"
                          fill="#204535"
                          stroke="white"
                          strokeWidth="3"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>
                )}
                <b>{name}</b>
              </div>
            ))}
          </div>
          <Conversation step={step} />
          <div className={s.input}>
            {guide.draft ?? '메시지 입력'}
            <button
              disabled={!guide.draft}
              onClick={advance}
              aria-label={step === questionStep ? '예시 질문 보내기' : '끼어들기 메시지 보내기'}
            >
              ↑
            </button>
          </div>
        </div>
        <small className={s.note}>실제 계정에 연결되지 않는 예시 대화예요.</small>
      </div>
    </section>
  );
}
