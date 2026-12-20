import { useEffect, useRef, useState } from 'react';
import { Vegetable } from './Vegetable';
import styles from './Comparison.module.css';

const modes = [
  { label: '탭마다 따로', together: false },
  { label: '모종에서 함께', together: true },
];
const question = '비 오는 날 넷이서 뭐 할까?';

export function ConversationComparison() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [together, setTogether] = useState(false);

  useEffect(() => {
    const element = section.current!;
    function followScroll() {
      const bounds = element.getBoundingClientRect();
      setTogether(bounds.top + bounds.height / 2 <= stage.current!.offsetHeight / 2);
    }
    followScroll();
    window.addEventListener('scroll', followScroll);
    window.addEventListener('resize', followScroll);
    return () => {
      window.removeEventListener('scroll', followScroll);
      window.removeEventListener('resize', followScroll);
    };
  }, []);

  function selectMode(join: boolean) {
    const bounds = section.current!.getBoundingClientRect();
    const start = window.scrollY + bounds.top;
    window.scrollTo({
      top: start + (join ? bounds.height - stage.current!.offsetHeight : 0),
      behavior: 'instant',
    });
    setTogether(join);
  }

  return (
    <section id="compare" className={styles.section} ref={section} aria-label="AI 대화 방식 비교">
      <div ref={stage} className={styles.stage} data-together={together}>
        <div className={styles.controls} role="group" aria-label="대화 방식">
          {modes.map(({ label, together: mode }) => (
            <button key={label} aria-pressed={together === mode} onClick={() => selectMode(mode)}>
              {label}
            </button>
          ))}
        </div>
        <div className={styles.copy} aria-live="polite">
          <h2>
            {together ? '한 번 물으면, 대화가 이어져요' : '탭을 옮길 때마다 또 복사, 붙여넣기?'}
          </h2>
          <p>
            {together
              ? '모종에서 토론을 시작하면 AI들이 앞선 답변을 읽고 아이디어를 더해요.'
              : '같은 질문을 두 번 쓰고, 다른 AI의 의견을 들으려면 답변까지 옮겨야 하죠.'}
          </p>
        </div>
        <div className={styles.scene}>
          <div className={styles.room}>
            <b>모종 그룹 채팅</b>
            <span>{question}</span>
          </div>
          {(['ChatGPT', 'Gemini'] as const).map((name, index) => (
            <div className={styles.tab} key={name}>
              <div className={styles.bar} aria-hidden="true">
                <i />
                {name}
              </div>
              <span>{question}</span>
              <div className={styles.reply}>
                <Vegetable name={name} />
                <div>
                  <b>{name}</b>
                  {index === 0
                    ? '집에서 영화 한 편 어때요?'
                    : together
                      ? '영화가 끝나면 네 명이 명장면을 따라 찍어 봐요!'
                      : '사진 찍기 놀이를 해 봐요!'}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
