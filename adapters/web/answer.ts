import { answerLimit } from '@/shared/textLimits';

type ExtractedAnswer = { text: string; markdown: string };

// 두 표현은 DOM을 읽는 동안에만 비교한다. 토론 발언은 NEXT 지시를 읽을 수 있게 유지한다.
export function selectAnswer(source: ExtractedAnswer, speech = false) {
  const text = source.text.trim();
  const markdown = source.markdown.trim();
  if (!speech && text && text.length <= answerLimit && markdown && markdown.length <= answerLimit)
    return { text: markdown, markdown: true as const };
  return { text };
}
