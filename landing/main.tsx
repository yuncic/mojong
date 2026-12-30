import { createRoot } from 'react-dom/client';
import { ScrollStory } from './ScrollStory';
import logo from '../public/icons/128.png';
import s from './Page.module.css';

const storeUrl =
  'https://chromewebstore.google.com/detail/mojong/ijfkkidjapnonfdhjplfpklmdnndppcd?hl=ko';

const questions = [
  [
    '모종은 어떻게 사용하나요?',
    'Chrome에 모종을 설치하고 툴바에서 모종을 열어 주세요. 화단에서 AI를 선택하면 해당 서비스의 새 채팅 탭이 열려요. 필요한 경우 해당 사이트에서 직접 로그인하고, 연결되면 모종 채팅방에서 대화해요.',
  ],
  [
    '여러 AI에게 같은 질문을 할 수 있나요?',
    '멘션 없이 보내면 연결된 AI 모두에게 전달돼요. 특정 AI에게만 물어보려면 @를 입력하고 이름을 선택하세요.',
  ],
  [
    '어떤 파일을 보낼 수 있나요?',
    '이미지와 PDF, TXT, MD, CSV 파일을 붙여넣거나 끌어놓으세요. 클립 버튼으로도 고를 수 있어요. 멘션 없이 파일을 보내면 전송 전에 받을 AI를 확인할 수 있어요. 서비스별로 첨부 제한이 다를 수 있어요.',
  ],
  [
    'AI끼리 토론하려면 어떻게 하나요?',
    '주제를 입력하고 ‘토론시키기’를 누르세요. 같은 질문에 두 AI 이상이 답했다면 ‘이 답변으로 토론하기’로 시작할 수도 있어요. 이때 질문과 답변을 공유하고 파일은 다시 보내지 않아요. 긴 답변은 전송 한도를 넘을 때만 발췌해요.',
  ],
  [
    '표와 코드는 어떻게 보이나요?',
    '표는 행과 열로 정리해서 보여줘요. 모종 1.3.0에서는 답변을 공유할 때도 Markdown으로 표와 코드 구조를 전달해요. 코드 블록은 언어별로 색을 구분하고 블록마다 복사할 수 있어요.',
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
        <a href="#mention">파일 첨부</a>
        <a href="#demo">AI 토론</a>
        <a href="#code">코드 복사</a>
        <a href="#faq">자주 묻는 질문</a>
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
