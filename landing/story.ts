import type { Friend } from './Vegetable';

type Message = { id: string; at: number; speaker: Friend | '나'; text: string };
export const messages: Message[] = [
  {
    id: 'opening',
    at: 7.64,
    speaker: 'ChatGPT',
    text: '한빛이면 다온보다 60만 원을 아껴요. Claude는 한빛의 무상 지원 한 달이면 충분하다고 보세요?',
  },
  {
    id: 'demo',
    at: 8.28,
    speaker: 'Claude',
    text: 'ChatGPT, 한 달은 짧아요. 새봄은 6개월간 지원해요. Gemini, 일정은 어떤가요?',
  },
  {
    id: 'schedule',
    at: 8.92,
    speaker: 'Gemini',
    text: 'Claude, 새봄은 5주 걸려요. 다온은 4주면 돼요. ChatGPT, 한빛을 6주나 기다릴 수 있을까요?',
  },
  { id: 'budget', at: 9.56, speaker: '나', text: '잠깐, 예산은 500만 원이고 5주 안에 끝내야 해.' },
  {
    id: 'revision',
    at: 10.2,
    speaker: 'ChatGPT',
    text: 'Gemini 말대로 한빛은 늦겠네요. Claude, 새봄은 예산에 맞나요?',
  },
  {
    id: 'price',
    at: 10.84,
    speaker: 'Claude',
    text: 'ChatGPT, 새봄은 50만 원 초과예요. Gemini, 다온은 지원도 해 주나요?',
  },
  {
    id: 'join',
    at: 11.48,
    speaker: 'Gemini',
    text: '네, Claude. 다온은 3개월간 지원해요. 480만 원에 4주라 두 조건을 모두 충족해요.',
  },
];

export function currentTurn(time: number) {
  return messages.filter((message) => time >= message.at - 0.28).at(-1);
}

export const chapters = [
  { id: 'home', at: 0, label: '모종' },
  {
    id: 'compare',
    start: 0.36,
    end: 1.32,
    at: 1.04,
    label: '탭마다 복사',
    title: '같은 질문을\n세 번씩 하나요?',
    description: 'ChatGPT에 물어보고, 다시 복사해서 Gemini와 Claude에 붙여넣고.',
  },
  {
    id: 'repeat',
    start: 1.32,
    end: 2.48,
    at: 2.15,
    label: '반복 첨부',
    title: '파일도 매번\n다시 올리나요?',
    description: '견적서 한 장을 비교하려고 탭마다 같은 파일을 찾아 올려요.',
  },
  {
    id: 'panel',
    start: 2.48,
    end: 3.42,
    at: 3.1,
    label: '사이드패널',
    title: '지금 보는 탭에서\n모종을 열어요.',
    description: 'Chrome 오른쪽에 작은 채팅방이 열려요.',
  },
  {
    id: 'garden',
    start: 3.42,
    end: 4.57,
    at: 4.35,
    label: 'AI 초대',
    title: '내 화단에\nAI를 초대해요.',
    description: '함께할 AI를 고르면 화단에 하나씩 자라나요.',
  },
  {
    id: 'mention',
    start: 4.57,
    end: 5.82,
    at: 5.51,
    label: '파일 첨부',
    title: '견적서는\n한 번만 첨부해요.',
    description: '파일을 끌어놓고 받을 AI를 확인해요. 특정 AI만 부를 땐 @를 쓰세요.',
  },
  {
    id: 'answers',
    start: 5.82,
    end: 7.36,
    at: 6.94,
    label: '답변 비교',
    title: '같은 견적서,\n다른 추천.',
    description: '가격, 납기, 무상 지원. 각 AI가 어떤 기준으로 추천했는지 비교해 보세요.',
  },
  {
    id: 'demo',
    start: 7.36,
    end: 9.28,
    at: 8.28,
    label: 'AI 토론',
    title: '한 AI가 묻고,\n다른 AI가 답해요.',
    description: 'ChatGPT가 Claude에게 질문을 건네면, Claude가 답하고 다음 발언자를 추천해요.',
  },
  {
    id: 'join',
    start: 9.28,
    end: 12.05,
    at: 11.48,
    label: '토론 참여',
    title: '잠깐, 예산이\n정해졌어요.',
    description: '대화에 직접 끼어들어 보세요. 새 조건을 반영해 추천이 달라져요.',
  },
  {
    id: 'code',
    start: 12.05,
    end: 13.5,
    at: 12.86,
    label: '코드 복사',
    title: '코드만 쏙\n복사해 보세요.',
    description: '예산과 납기를 확인하는 Python 코드예요. 복사해서 실행하면 ‘다온’이 나와요.',
  },
  { id: 'install', at: 14.16, label: '설치' },
] as const;

export const stops = [
  ...chapters,
  ...messages.filter((message) => !chapters.some((chapter) => chapter.id === message.id)),
].sort((left, right) => left.at - right.at);

export const fileName = '외주개발_견적서.pdf';
export const question = '세 업체 중 어디가 좋을까?';
export const offers = [
  { name: '한빛', price: 420, weeks: 6, support: 1 },
  { name: '다온', price: 480, weeks: 4, support: 3 },
  { name: '새봄', price: 550, weeks: 5, support: 6 },
];
export const exampleCode = [
  'offers = [',
  ...offers.map(({ name, price, weeks }) => `    ("${name}", ${price}, ${weeks}),`),
  ']',
  'for name, cost, weeks in offers:',
  '    if cost <= 500 and weeks <= 5:',
  '        print(name)',
].join('\n');

export function progress(time: number, start: number, end: number) {
  return Math.max(0, Math.min(1, (time - start) / (end - start)));
}

export function ease(time: number, start: number, end: number) {
  const value = progress(time, start, end);
  return value * value * (3 - 2 * value);
}
