import type { DeliveryFailure } from '@/shared/deliveryFailure';
import { normalize, type Site } from './dom';

const errorSelectors = {
  chatgpt: '[data-testid="conversation-turn-error"], [data-testid="toast"]',
  gemini: 'mat-snack-bar-container, .mat-mdc-snack-bar-container, response-error',
  claude: '[data-testid="error-message"], [data-testid="toast"], [data-sonner-toast]',
};

const rules: [DeliveryFailure, RegExp][] = [
  [
    'contextLength',
    /length limit for this (chat|conversation)|context (window|length).*(exceed|limit|full)|conversation is too long|maximum length for this conversation|대화.{0,15}(너무 (길|깁)|길이 (제한|한도)|최대 길이)/i,
  ],
  [
    'inputLength',
    /(message|input|prompt|text).{0,40}too long|exceeds? the (maximum )?(input|character|token) limit|(메시지|입력|프롬프트|텍스트).{0,25}(너무 (길|깁)|길이 제한.{0,10}초과)|글자 수.{0,10}초과/i,
  ],
  [
    'usageLimit',
    /too many requests|rate limit exceeded|reached (your|the) .{0,40}limit|(?:usage|hour|weekly|daily|session) limit reached|한도(에|를).{0,6}(도달|초과)|사용량 제한.{0,6}(도달|초과)/i,
  ],
  [
    'login',
    /(sign|log) in (again|to continue)|session (has )?expired|로그인(이 필요|해 주세요)|세션이 만료/i,
  ],
  [
    'network',
    /network error|connection lost|check your (internet )?connection|네트워크 (오류|연결)|인터넷 연결을 확인/i,
  ],
  ['service', /something went wrong|failed to send|메시지.{0,8}전송.{0,5}실패|오류가 발생/i],
];

export function classifyFailure(text: string) {
  const message = normalize(text);
  if (/switching to|use another model|다른 모델.{0,12}(전환|사용)/i.test(message)) return;
  return rules.find(([, pattern]) => pattern.test(message))?.[0];
}

export function watchFailures(site: Site) {
  const selector = `[role="alert"], [role="alertdialog"], ${errorSelectors[site.model]}`;
  const content = [
    site.editor,
    site.question,
    site.response,
    'user-query',
    'message-content',
    '[data-testid="user-message"]',
    '[data-testid="assistant-message"]',
  ].join(',');
  function visibleErrors() {
    const errors = new Map<HTMLElement, DeliveryFailure>();
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
      if (
        element.closest('[hidden],[aria-hidden="true"]') ||
        element.closest(content) ||
        element.querySelector(content)
      )
        continue;
      if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const failure = classifyFailure(element.innerText);
      if (failure) errors.set(element, failure);
    }
    return errors;
  }

  // 기존 경고와 대화 본문은 이번 요청의 실패 근거로 쓰지 않는다.
  let previous = visibleErrors();
  return () => {
    const current = visibleErrors();
    const failure = Array.from(current).find(([node, code]) => previous.get(node) !== code);
    previous = current;
    return failure?.[1];
  };
}
