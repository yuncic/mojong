// 입력창과 메시지 검증 모두 JavaScript 문자열 길이(UTF-16)로 센다.
export const messageLimit = 30_000;
export const followLimit = 10_000;
export const answerLimit = 100_000;
// 링크 주소와 표 구분선은 원문 글자 수에 포함하지 않는다.
export const markdownLimit = answerLimit * 2;

// 마지막 답변 전문, 새 질문, 인용 태그와 안내 문구를 한 번에 전달한다.
export const promptLimit = answerLimit + messageLimit + 1_024;
export const answerOverflow = '답변이 100,000자를 넘었어요. AI 탭에서 전체 답변을 확인해 주세요.';
