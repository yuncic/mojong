import { friends, type Friend } from './Vegetable';

type Line = { speaker: Friend | '나'; text: string };
export const dialogue: Line[] = [
  { speaker: '나', text: '토요일에 친구 네 명이서 뭐 하면 좋을까?' },
  { speaker: 'ChatGPT', text: '한강에서 피크닉 어때요? 돗자리랑 간식만 있으면 돼요.' },
  { speaker: 'Gemini', text: '피크닉 전에 자전거로 한 바퀴 돌면 더 재밌겠어요!' },
  { speaker: 'Claude', text: '자전거를 못 타는 친구도 있을 수 있어요. 산책은 어때요?' },
  { speaker: 'ChatGPT', text: '그럼 산책하며 한 명씩 사진 미션을 내봐요.' },
  { speaker: '나', text: '잠깐, 비가 온대! 실내에서 1인당 만 원으로 가능할까?' },
  { speaker: 'Gemini', text: '산책 대신 보드게임 카페는 어때요? 네 명이면 팀전도 돼요.' },
  { speaker: 'Claude', text: '음료까지 시키면 만 원을 넘길 수 있어요. 집에서 놀면요?' },
  { speaker: 'Gemini', text: '아까 사진 미션을 살려 봐요! 집에서 영화 포스터 따라 찍기 어때요?' },
  { speaker: 'ChatGPT', text: '좋아요. 두 팀으로 나눠 포스터를 찍고, 남은 시간엔 그 영화를 봐요.' },
  {
    speaker: 'Claude',
    text: '집에 있는 영화를 고르면 대여료도 없어요. 간식비는 넷이서 최대 4만 원이에요.',
  },
];
export const questionStep = friends.length;
export const lastStep = questionStep + dialogue.length;

export function guideFor(step: number, next?: Friend) {
  if (step < questionStep)
    return {
      title: 'AI를 초대해요',
      description: '스크롤을 내리거나 + 버튼을 눌러 보세요. AI가 들어올 때마다 채소가 쏙 올라와요.',
      button: `${next} 초대하기 ＋`,
    };
  const index = step - questionStep;
  const line = dialogue[index];
  if (line?.speaker === '나') {
    return index === 0
      ? {
          title: '한 번에 물어봐요',
          description: 'AI 세 명이 모였어요. 채팅방에 질문을 하나 던져 볼까요?',
          button: '질문 보내기',
          draft: line.text,
        }
      : {
          title: '잠깐, 나도 한마디!',
          description: '비 예보가 생겼어요. 대화 중간에 장소와 예산을 알려주면 어떻게 달라질까요?',
          button: '끼어들기',
          draft: line.text,
        };
  }
  if (step === lastStep)
    return {
      title: '계획이 완성됐어요',
      description:
        '한강 산책에서 집에서 하는 영화 놀이로 바뀌었어요. 처음 나온 사진 미션도 살리고, 예산도 지켰어요.',
      button: '처음부터 다시 보기 ↺',
    };
  const joined = dialogue.slice(1, index).some((line) => line.speaker === '나');
  return {
    title: joined ? '내 의견을 반영해요' : '서로 의견을 나눠요',
    description: joined
      ? '비가 와도 괜찮은 장소를 찾고, 만 원 안에서 할 수 있는 활동을 함께 골라요.'
      : '한 AI의 제안에 다른 AI가 의견을 보태거나 다른 방법을 제안해요.',
    button: '다음 답변 보기',
  };
}
