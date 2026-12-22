export const failureCodes = [
  'inputLength',
  'contextLength',
  'usageLimit',
  'login',
  'network',
  'service',
  'draftChanged',
  'unexpectedFile',
  'notReady',
  'beforeClick',
  'unconfirmed',
  'responseTimeout',
] as const;

export type DeliveryFailure = (typeof failureCodes)[number];

export const failureAdvice: Record<DeliveryFailure, string> = {
  inputLength: '입력 길이 제한을 넘었어요. 질문이나 함께 보낸 답변을 줄여 주세요.',
  contextLength: '대화 길이 한도에 도달했어요. 새 채팅에서 다시 시도해 주세요.',
  usageLimit: '사용량 제한이 표시됐어요. 탭에서 다시 사용할 수 있는 시간을 확인해 주세요.',
  login: '로그인이 필요해요. 탭에서 로그인한 뒤 다시 시도해 주세요.',
  network: '연결 오류가 표시됐어요. 다시 보내기 전에 탭에서 전송 여부를 확인해 주세요.',
  service: '서비스 오류가 표시됐어요. 탭에서 처리 상태를 확인해 주세요.',
  draftChanged: '입력창 내용이 원문과 달라 보내지 않았어요. 탭에 남은 내용을 확인해 주세요.',
  unexpectedFile: '입력창에 첨부 파일이 생겨 보내지 않았어요. 탭에서 파일을 확인해 주세요.',
  notReady: '탭이 전송 가능한 상태가 아니에요. 입력창과 기존 대화를 확인해 주세요.',
  beforeClick: '입력창이나 보내기 버튼을 확인하지 못해 전송하지 못했어요. 탭을 확인해 주세요.',
  unconfirmed:
    '보내기를 눌렀지만 전송을 확인하지 못했어요. 중복 전송을 피하려면 먼저 탭을 확인해 주세요.',
  responseTimeout: '답변 갱신을 2분 동안 확인하지 못했어요. 탭에서 답변을 확인해 주세요.',
};
