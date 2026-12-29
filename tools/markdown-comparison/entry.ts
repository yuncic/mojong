import { selectAnswer } from '@/adapters/web/answer';
import { chatgpt } from '@/adapters/web/chatgpt';
import { gemini } from '@/adapters/web/gemini';
import { claude } from '@/adapters/web/claude';
import { relayPrompt } from '@/features/chat/turn';
import { answerLimit, promptLimit, messageLimit } from '@/shared/textLimits';
window.measure = {
  selectAnswer,
  chatgpt,
  gemini,
  claude,
  relayPrompt,
  answerLimit,
  markdownLimit: answerLimit * 2, // 1.2.0 비교 기준
  promptLimit,
  messageLimit,
};
