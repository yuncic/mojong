# 웹 탭 두 개에서 대화를 이어갈 수 있는가?

[이슈 #9](https://github.com/yuncic/mojong/issues/9)에서 2026년 12월 19일에 검증한 범위다. 직접 운영하는 웹 탭끼리 사이드패널에서 응답을 전달할 수 있었다. 기존 상용 AI 서비스 두 곳의 웹 로그인 세션을 자동 연결할 수 있다는 근거는 확보하지 못했다.

## 실제 모델 검증

실험 탭은 각자 다른 출처에서 실행된다. 웹페이지가 명시적으로 시작, 취소, 스트리밍, 완료 이벤트를 지원한다. 확장은 두 URL만 허용하고, 서비스 워커가 발신 탭과 턴 ID를 함께 검사한다. 테스트 탭이 보내는 중복 완료와 늦은 응답도 이 지점에서 걸러낸다. 사이드패널의 후속 질문을 켜면 첫 답변과 지정한 질문을 한 번만 다른 탭에 전달한다.

| 관찰 | 결과 |
| --- | --- |
| A가 받은 질문 | What is the capital of France? Answer in one short sentence. |
| A의 답변 | The capital of France is Paris. |
| B가 받은 내용 | A의 답변과 “What city is mentioned in the previous answer? Give only the city name.” |
| B의 답변 | The capital of France is Paris. |

B가 받은 텍스트를 직접 비교해 원래 질문과 다른 대화 기록이 포함되지 않은 것을 확인했다. B는 도시 이름을 포함했지만 도시만 답하라는 지시는 지키지 않았다. 앞선 실험에서도 A에 세 단어를 요구했을 때 설명이 붙어 문자열 일치 검사가 실패했다. 모델의 추론 품질과 전달 성공을 구분한다.

각 탭은 [Qwen2.5 0.5B Instruct](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct)와 [SmolLM2 360M Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct)를 Transformers.js와 WebAssembly로 실행한다. 로컬 서버는 정적 파일과 가중치만 제공한다. 추론과 응답 중계에 AI CLI, 웹 계정, 외부 추론 서버, 별도 API 키를 쓰지 않는다.

## 직접 실행

저장소 루트에서 Node.js 22.18 이상으로 실행한다. 가중치 두 개는 합계 약 1.17 GB이며 Git에서 제외했다. 테스트 응답만 쓰면 모델 다운로드를 생략한다.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm lab:models
pnpm lab
```

1. Chrome의 확장 프로그램 관리 화면에서 개발자 모드를 켜고 압축 해제된 확장으로 `.output/chrome-mv3`을 로드한다. 이미 같은 경로를 로드했다면 새로고침한다.
2. 확장 아이콘으로 모종을 열고 **실험 탭 열기**를 누른다. 두 탭은 `127.0.0.1:4177/mojong-lab`과 `127.0.0.1:4178/mojong-lab`이다. 로그인은 필요 없다.
3. 기본 모드는 정해진 테스트 응답이다. 실제 모델을 쓰려면 각 탭에서 모델 실행 버튼을 누른다. 패널에 두 모델의 이름과 **중계 연결됨**이 표시될 때까지 기다린다.
4. 다른 작업 탭으로 돌아와 후속 질문을 켜고 위 질문 앞에 `@A `를 붙여 보낸다. 두 번째 탭에는 후속 질문을 수정해 보낼 수도 있다. 순서를 바꾸려면 `@B `로 시작한다.
5. 테스트를 마치면 실험 탭을 닫고 정적 서버를 실행한 터미널에서 Ctrl+C를 누른다.

## 자동 검증

정적 서버가 실행 중이면 먼저 종료한다. 테스트가 두 포트를 직접 열고 독립된 Chrome for Testing 프로필과 함께 종료한다. 별도 브라우저를 이미 설치했다면 실행 파일의 절대 경로를 `CHROME_BIN`으로 지정해 설치 단계를 생략할 수 있다.

```sh
pnpm exec playwright install chromium
pnpm lab:test
pnpm lab:test --models
```

## Chrome에서 관찰한 동작

Chrome for Testing 153.0.8010.12에서 Playwright로 확장 페이지와 실제 사이드패널을 열었다. 확장 페이지에서 같은 확장의 사이드패널 뷰를 찾아 입력하고 패널의 메시지 변화를 관찰했다. 평소 사용하는 Chrome 프로필에는 설치하지 않았다.

- 정해진 응답을 쓰는 두 탭에서 A의 첫 조각을 확인하고, 중복 완료와 늦은 응답을 주입해도 B의 답변이 하나만 남는 것을 확인했다. 중단한 경우 B의 입력이 그대로였다.
- 실제 모델을 탭의 메인 스레드에서 실행하니 완성된 답만 한꺼번에 표시됐다. 웹 워커로 계산을 옮긴 뒤 사이드패널에 `The`, `The capital`, `The capital of` 순서로 중간 응답이 표시됐다.
- Chrome의 활성 탭 ID는 시작과 종료 때 같았고 `tabs.onActivated` 이벤트가 발생하지 않았다. B 탭을 닫으면 패널에 연결 대기가 표시됐다. Playwright의 테스트용 브라우저 설정에서 확인한 결과이며 실제 장시간 유휴 탭을 보장하지 않는다.
- Qwen에서 일부 답변을 받은 뒤 중단하니 모델 워커가 종료됐다. SmolLM2의 입력은 그대로였고 추가 응답도 생기지 않았다. 같은 탭에서 다시 호출하려면 모델을 다시 실행한다.

단위 테스트 3건과 타입 검사, ESLint, Prettier, WXT 빌드가 로컬에서 통과했다. 이 브랜치의 PR CI는 실행하지 않았다.

## 원래 후보별 판단

아래 결과는 공식 문서 기준이다. 제삼자 사이트의 로그인 정보나 대화는 읽지 않았으며 실제 전송도 시도하지 않았다.

| 후보 | 확인한 근거와 판단 |
| --- | --- |
| [ChatGPT](https://openai.com/policies/row-terms-of-use/) | 개인용 약관이 출력의 자동 추출을 제한한다. 웹 응답을 읽는 방식은 제외했다. |
| [Codex](https://developers.openai.com/codex/app-server/) | App Server에서 스트리밍을 지원한다. 이미 열린 웹 탭을 제어하는 경로로 확인되지 않아 이번 실험에서 제외했다. |
| [Claude](https://www.anthropic.com/legal/consumer-terms) | API 키나 별도의 명시적 허가 없는 자동 접근을 제한한다. |
| [피클](https://www.pickle.com/terms-of-service) | 제공 앱 외 접근 및 데이터 수집에 관한 제한을 확인했다. 웹 응답 자동 추출은 제외했다. |
| [Meta Muse](https://www.meta.com/help/superintelligence/1687253048996149/) | 커넥터는 Muse가 외부 앱을 사용하게 해 준다. 확장이 Muse에 직접 질문을 보내고 응답을 구독하는 권한은 확인하지 못했다. |
| [Gemini](https://ai.google.dev/gemini-api/docs/api-key) | 공식 Gemini API는 별도 인증을 사용한다. 로그인된 웹 탭에서 제삼자 확장이 자동 송수신할 수 있는 공식 경로는 확인하지 못했다. |

## 남은 제약

대화는 한 프로필에 한 방으로 가정한다. 최근 멘션 대상만 로컬에 저장한다. 서비스 워커 재시작 뒤 대화 복구, 실제 웹 로그인 판별, 비활성 탭의 동결과 메모리 회수, 여러 창과 장시간 대화는 검증하지 않았다. 모델 출력은 16개 새 토큰까지로 제한했다. 실제 서비스가 제공하는 연동 계약이나 명시적 허가를 받으면 같은 시험을 해당 서비스에 적용한다.
