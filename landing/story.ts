import type { Friend } from './Vegetable';

export const chapters = [
  { id: 'home', at: 0, label: '모종' },
  {
    id: 'compare',
    start: 0.32,
    end: 2.48,
    at: 1.65,
    label: '탭마다 복사',
    title: '같은 질문을\n세 번씩 하나요?',
    description: '탭을 옮기고, 붙여넣고, 다시 다른 탭으로.',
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
    end: 5.6,
    at: 5.22,
    label: '멘션',
    title: '한 번만\n물어보세요.',
    description: '@로 부른 AI에게만, 멘션을 빼면 모두에게 보내요.',
  },
  {
    id: 'answers',
    start: 5.6,
    end: 6.88,
    at: 6.6,
    label: '답변 비교',
    title: '세 가지 생각을\n한눈에.',
    description: '같은 질문에 어떤 답이 돌아왔는지 바로 비교해요.',
  },
  {
    id: 'demo',
    start: 6.88,
    end: 8.92,
    at: 8.2,
    label: 'AI 토론',
    title: '대화 중간에\n끼어들어 봐요.',
    description: '토론 중에 조건을 바꾸면 AI들이 서로의 의견을 읽고 다시 제안해요.',
  },
  { id: 'install', at: 9.8, label: '설치' },
] as const;

export const question = '토요일에 친구 넷이서 뭐 할까?';
type Message = { at: number; speaker: Friend | '나'; text: string };
export const messages: Message[] = [
  { at: 5.5, speaker: '나', text: question },
  { at: 5.86, speaker: 'ChatGPT', text: '한강에서 피크닉은 어때요?' },
  { at: 6.14, speaker: 'Gemini', text: '자전거로 강변을 달려 봐요!' },
  { at: 6.42, speaker: 'Claude', text: '두 팀으로 나눠 사진 미션을 해요.' },
  { at: 7.05, speaker: '나', text: '잠깐, 비가 온대! 실내에서 만 원씩만 쓰자.' },
  { at: 7.45, speaker: 'ChatGPT', text: '그럼 집에서 영화 보는 건 어때요?' },
  { at: 7.8, speaker: 'Gemini', text: 'Claude의 사진 미션도 살려서 영화 포스터를 따라 찍어요!' },
  {
    at: 8.12,
    speaker: 'Claude',
    text: '좋아요! 집에서 찍고 영화를 보면 간식비로 넷이서 4만 원을 쓸 수 있어요.',
  },
];

export function progress(time: number, start: number, end: number) {
  return Math.max(0, Math.min(1, (time - start) / (end - start)));
}

export function ease(time: number, start: number, end: number) {
  const value = progress(time, start, end);
  return value * value * (3 - 2 * value);
}
