import { createRoot } from 'react-dom/client';
import { ScrollStory } from './ScrollStory';
import logo from '../public/icons/128.png';
import s from './Page.module.css';

const storeUrl =
  'https://chromewebstore.google.com/detail/mojong/ijfkkidjapnonfdhjplfpklmdnndppcd?hl=ko';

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
        <a href="#demo">AI 토론</a>
      </nav>
      <a className={s.chrome} href={storeUrl}>
        Chrome에 추가
      </a>
    </header>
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
      <Header />
      <main>
        <ScrollStory storeUrl={storeUrl} />
        <FAQ />
      </main>
      <footer id="release">
        <Brand />
        <h2>내 화단에 AI를 초대해 볼까요?</h2>
        <p>Chrome에 모종을 추가하고 첫 대화를 시작해 보세요.</p>
        <a className={s.chrome} href={storeUrl}>
          Chrome에 추가
        </a>
      </footer>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
