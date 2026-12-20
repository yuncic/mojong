import { createRoot } from 'react-dom/client';
import { Scenery } from './Scenery';
import { ConversationComparison } from './ConversationComparison';
import { GardenDemo } from './GardenDemo';
import { friends, Vegetable } from './Vegetable';
import logo from '../public/icons/128.png';
import s from './Page.module.css';

const storeUrl =
  'https://chromewebstore.google.com/detail/mojong/ijfkkidjapnonfdhjplfpklmdnndppcd?hl=ko';

function InstallButton({ primary = false }: { primary?: boolean }) {
  return (
    <a className={primary ? s.cta : s.chrome} href={storeUrl}>
      <span aria-hidden="true" />
      Chrome에 추가
    </a>
  );
}

const questions = [
  [
    '모종은 어떻게 사용하나요?',
    'Chrome에 모종을 설치하고 툴바에서 모종을 열어 주세요. 화단에서 AI를 선택하면 해당 서비스의 탭이 열려요. 필요한 경우 해당 사이트에서 직접 로그인하고, 연결되면 모종 채팅방에서 대화해요.',
  ],
  [
    '여러 AI에게 같은 질문을 할 수 있나요?',
    '네. 같은 메시지에서 여러 AI를 멘션하면 각각의 의견을 한곳에서 비교할 수 있어요. 함께 토론하기를 선택하면 서로의 답변을 읽고 이어서 말해요.',
  ],
  [
    '체험하면 내 AI 계정에 연결되나요?',
    '이 페이지에서는 미리 준비한 예시 대화만 보여줘요. 계정에 접근하거나 AI 서비스에 질문을 보내지 않아요.',
  ],
  [
    '어디에서 설치할 수 있나요?',
    <>
      PC에서 <a href={storeUrl}>Chrome 웹 스토어의 모종 페이지</a>를 열고 ‘Chrome에 추가’를 눌러
      주세요.
    </>,
  ],
] as const;
function Brand() {
  return (
    <a className={s.brand} href="#home">
      <img src={logo} alt="" />
      mojong
    </a>
  );
}
function Header() {
  return (
    <header>
      <Brand />
      <nav>
        <a href="#compare">모종 소개</a>
        <a href="#faq">자주 묻는 질문</a>
      </nav>
      <a className={s.preview} href="#demo">
        대화 미리보기
      </a>
    </header>
  );
}
function Hero() {
  return (
    <section className={s.hero} id="home">
      <Scenery />
      <Header />
      <div className={s.intro}>
        <h1>
          내가 쓰는 AI를{' '}
          <em>
            한자리에
            <svg viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true">
              <path
                d="M5 16Q124 -8 293 13"
                stroke="#ffcd46"
                strokeWidth="9"
                fill="none"
                strokeLinecap="round"
              />
            </svg>
          </em>
        </h1>
        <p>
          여러 AI를 한 채팅방에 초대하고,
          <br />
          서로의 답변을 이어가며 함께 이야기해요.
        </p>
        <InstallButton primary />
      </div>
      <div className={s.cast}>
        {friends.map((name) => (
          <a href="#demo" key={name}>
            <b>{name}</b>
            <Vegetable name={name} />
          </a>
        ))}
      </div>
      <a className={s.scroll} href="#compare">
        스크롤해서 만나보기 <span />
      </a>
    </section>
  );
}
function FAQ() {
  return (
    <section id="faq" className={s.faq}>
      <h2>자주 묻는 질문</h2>
      {questions.map(([title, answer]) => (
        <details key={title}>
          <summary>{title}</summary>
          <p>{answer}</p>
        </details>
      ))}
    </section>
  );
}
function App() {
  return (
    <>
      <main>
        <Hero />
        <ConversationComparison />
        <GardenDemo />
        <FAQ />
      </main>
      <footer id="release">
        <Brand />
        <h2>내 화단에 AI를 초대해 볼까요?</h2>
        <p>Chrome에 모종을 추가하고 첫 대화를 시작해 보세요.</p>
        <InstallButton />
      </footer>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
