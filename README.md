<p align="center">
  <a href="https://mojong.site/"><img src="./landing/public/og.png" width="680" alt="모종(mojong) 화단에 모인 ChatGPT, Gemini, Claude" /></a>
</p>

<h1 align="center">모종 | 멀티 AI 그룹 채팅</h1>

<p align="center">
  <strong>ChatGPT, Gemini, Claude와 한 방에서 대화하는 Chrome 확장 프로그램</strong>
</p>
<p align="center">
  <a href="https://chromewebstore.google.com/detail/mojong/ijfkkidjapnonfdhjplfpklmdnndppcd?hl=ko"><strong>Chrome에 추가</strong></a> &nbsp; | &nbsp;
  <a href="https://mojong.site/">사용 예시 보기</a> &nbsp; | &nbsp;
  <a href="https://github.com/yuncic/mojong/releases">업데이트 내역</a>
</p>

ChatGPT가 짠 여행 일정에 Gemini의 의견을 듣고 싶을 때, 어디까지 복사해서 보내시나요? Claude에게 두 일정의 차이까지 물으려면 탭을 오가며 답변을 다시 옮겨야 해요. 중간에 예산이 바뀌면 같은 조건을 세 번 설명하게 되죠.

모종에서는 **한 번만 질문하고 세 AI의 답을 한 화면에서 비교**할 수 있어요. 이미 쓰는 AI 웹 탭을 연결하므로 별도 API 키가 필요 없어요. 토론을 시작하면 모종이 앞선 발언을 다음 AI에게 전달해요. 도중에 내가 조건을 바꾸면 다음 발언부터 새 조건이 반영돼요.

## 첫 대화 시작하기

1. [Chrome 웹 스토어](https://chromewebstore.google.com/detail/mojong/ijfkkidjapnonfdhjplfpklmdnndppcd?hl=ko)에서 모종을 설치하고 툴바에서 모종을 열어요.
2. 화단의 `+`를 눌러 AI를 초대해요. 각 서비스의 **새 채팅** 탭이 열려요. 로그인이 필요하면 해당 사이트에서 직접 로그인해 주세요.
3. 화단에 식물이 나타나면 사이드패널에서 질문해 보세요. 오른쪽 위의 확장 버튼을 누르면 같은 대화방이 별도 창으로 열려요.

| 하고 싶은 일       | 입력 예시                                              | 모종의 동작                                                              |
| ------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------ |
| 한 명에게 묻기     | `@ChatGPT 부산 당일치기 일정을 짜 줘.`                 | `@`를 입력하고 방향키와 Enter로 상대를 골라요.                           |
| 두 답변 비교하기   | `@Gemini @Claude 비 오는 날 부산에서 어디가 좋을까?`   | 선택한 두 AI가 같은 질문에 각자 답해요.                                  |
| 모두에게 묻기      | `부산역 근처에서 저녁 먹을 곳을 추천해 줘.`            | 멘션이 없으면 연결된 AI 모두에게 보내요.                                 |
| 한 답변을 이어받기 | `@Claude 이 일정에서 이동 시간이 빠듯한 곳을 짚어 줘.` | **마지막 완료 답변 함께 보내기**를 체크하면 표시된 AI의 답변도 전달해요. |

스크린샷은 입력창에 붙여넣거나 끌어다 놓으세요. 일반 질문에 PNG, JPEG, WebP 이미지 한 장을 최대 5 MiB까지 첨부할 수 있어요. 멘션 없이 이미지를 보낼 때는 전체 전송 전에 받는 AI를 한 번 더 확인해요.

<details>
<summary>화단과 이미지 첨부 화면 보기</summary>

<p align="center">
  <img src="./docs/images/issue-16/preview.png" width="340" alt="세 AI가 연결된 모종 사이드패널에서 파란 사각형 이미지와 질문을 전송하기 전 화면" />
</p>

화단에서 식물을 누르면 캐릭터를 바꿀 수 있고, AI 이름을 누르면 해당 탭으로 이동해요.

</details>

## 새 주제나 방금 받은 답변으로 토론하기

**처음부터 토론하고 싶다면** AI를 두 명 이상 연결하고 주제를 입력한 뒤 **토론시키기**를 누르세요. 멘션이 없으면 연결된 AI 모두가 참여해요. 일부만 초대하려면 이름을 두 개 이상 멘션하세요. 아래 예시처럼 “토론해 봐”라고 입력하고 Enter를 눌러도 돼요.

**답을 먼저 비교하고 싶다면** 일반 질문을 보내세요. 같은 질문에 두 명 이상이 답하고 모든 요청이 끝나면 입력창 위에 토론 제안이 나타나요. 참여자와 공유 범위를 확인하고 **이 답변으로 토론하기**를 누르세요. 작성 중이던 다음 질문과 첨부 파일은 토론이 끝나면 돌아와요.

> **나**　부산 당일치기 여행에 해운대를 넣을지 토론해 봐. 오후 6시 부산역 기차야.
>
> **ChatGPT**　오전에 해운대부터 들르고 오후에 부산역 쪽으로 돌아오면 바다도 볼 수 있어요.
>
> **Gemini**　오전에 해운대까지 가면 왕복 이동이 길어요. 부산역에서 가까운 영도를 추천해요.
>
> **나**　참, 우리 부산역 도착이 낮 12시야.
>
> **Claude**　정오 도착이면 ChatGPT가 제안한 오전 일정은 어려워요. Gemini가 말한 영도에서 점심을 먹고 한 곳만 더 들르는 건 어때요?

토론에서는 각 AI가 두 번씩 발언해요. **일시정지**를 누르면 현재 발언을 마친 뒤 기다리고, **재개**하면 다음 차례부터 이어가요. ChatGPT와 Gemini 사이에서만 직전 답변을 주고받게 하려면 둘 중 한 명을 멘션하고 **번갈아 답하기**에서 후속 질문과 추가 횟수를 정할 수 있어요.

### 어떤 내용이 다른 AI에게 전달되나요?

- **일반 질문**은 지정한 수신자에게 보내요. 다른 AI의 답변은 공유 옵션을 켜야 함께 전달돼요. 각 서비스의 탭에는 그 탭에서 주고받은 대화가 남을 수 있어요.
- **번갈아 답하기**는 직전 답변 전문과 후속 질문을 전달해요.
- **토론시키기**는 입력한 주제로 시작해요. 토론 중에는 주제, 참여자 이름, 앞선 발언 일부와 내가 추가한 의견을 다음 발언자에게 전달해요.
- **이 답변으로 토론하기**는 원래 질문과 완료된 답변도 각 참여자의 첫 발언 때 공유해요. 전송 한도를 넘을 때만 긴 답변을 고르게 발췌해요. 파일 자체는 다시 보내지 않지만, 답변에 포함된 파일 내용은 공유될 수 있어요.
- 모종은 브라우저에서 각 서비스의 웹 화면을 사용해요. 각 서비스의 이용 조건과 계정별 사용량 제한이 적용돼요. 기존 채팅 기록은 불러오지 않아요.

## 질문 한 번이 여러 탭을 오가는 과정

모종은 Chrome Manifest V3 확장입니다. **서비스 워커가 질문을 보낼 탭과 발언 순서를 관리합니다.** 각 탭에서 실행되는 콘텐츠 스크립트가 웹페이지의 입력창에 질문을 쓰고 전송 버튼을 누릅니다. 답변이 화면에 나타나면 같은 경로로 채팅방에 전달합니다.

<p align="center">
  <img src="./docs/images/message-flow.png" width="820" alt="모종의 메시지 흐름. 사이드패널과 전체 화면 창은 서비스 워커와 질문과 대화방 상태를 주고받고, 서비스 워커는 ChatGPT, Gemini, Claude 탭과 전송 요청과 응답 이벤트를 주고받습니다." />
</p>

### 답변이 서로 섞이지 않도록

[React 채팅방](features/chat/ChatRoom.tsx)은 사이드패널과 전체 화면에서 [화단](features/chat/garden/Garden.tsx)과 입력창을 함께 사용합니다. [전송 계획](features/chat/submission.ts)이 멘션과 공유 옵션을 해석하고, [서비스 워커](entrypoints/background/index.ts)는 Chrome의 메시지 포트로 각 탭과 통신합니다. TypeScript로 메시지 타입을 정의하고, 실행 중에 들어오는 값은 [Zod 스키마](shared/protocol.ts)로 검사합니다.

동시에 질문하면 답변 순서가 매번 달라집니다. [세션](features/chat/background/session.ts)은 AI별 작업을 따로 관리하고 [요청 ID와 발언자](features/chat/turn.ts)가 일치하는 이벤트만 현재 답변에 반영합니다. 중단한 질문의 응답이 뒤늦게 도착해도 새 질문의 답변이나 다음 발언으로 이어지지 않습니다.

### 답변이 보이는 시점과 끝나는 시점 구분하기

[콘텐츠 스크립트](entrypoints/lab.content.ts)는 [사이트별 어댑터](adapters/web/)를 통해 질문을 입력하고 전송합니다. 사이트마다 입력창과 생성 중단 버튼, 답변 영역이 달라서 이 부분을 분리했습니다.

[응답 수집 코드](adapters/web-chat.ts)는 `MutationObserver`로 화면 변화를 감지합니다. 본문이 바뀌면 `snapshot`으로 현재 내용을 보내고, 사이트별 완료 조건을 확인한 뒤 `done`을 보냅니다. 비활성 탭에서 화면 갱신이 늦어지면 완료 신호를 다시 확인합니다. 사이트 구조가 바뀌거나 화면 갱신이 멈추면 중계가 지연될 수 있습니다. 전송 여부가 불분명할 때는 재전송 전에 원본 탭을 확인하세요.

[긴 답변이 잘리던 문제](https://github.com/yuncic/mojong/pull/21)는 시간 제한을 적용하는 기준을 바꿔 해결했습니다. 본문이 달라질 때마다 2분 타이머를 다시 시작합니다. 4,096자부터는 화면과 저장소에 긴 문자열을 매번 복사하지 않도록 100ms 동안 들어온 변경을 모아 반영합니다.

### 토론 순서와 복구 범위 정하기

[토론 로직](features/chat/debate.ts)은 매 발언마다 주제와 이전 의견, 사용자의 새 발언을 조합합니다. AI가 추천한 다음 발언자가 이번 차례에 말할 수 있는 후보인지 검사합니다. 추천이 없거나 유효하지 않으면 남은 후보 중 첫 번째를 선택합니다.

[최근 대화와 마지막 답변](features/chat/background/history.ts)은 `chrome.storage.session`에 보관합니다. 서비스 워커가 재시작되면 기록을 복구하되 전송 중이던 질문은 자동으로 다시 보내지 않습니다. [캐릭터 선택](features/chat/garden/characterStorage.ts)은 브라우저를 다시 열어도 유지하도록 `chrome.storage.local`에 저장합니다.

## 혼자 개발하면서 변경을 검증하는 방법

[GitHub Projects](https://github.com/users/yuncic/projects/2)에서 작업 상태를 관리합니다. [개발 규칙](AGENTS.md)에 따라 이슈마다 완료 조건을 먼저 적고, `main`에서 `yuncic/ISSUE-번호` 브랜치를 만들어 PR 하나로 연결합니다.

| 단계                                       | 확인하는 내용                                                                                                                                                                            |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [GitHub Actions](.github/workflows/ci.yml) | PR마다 잠금 파일로 의존성을 설치하고 타입 검사, ESLint, Prettier, Vitest, 확장 빌드를 실행합니다.                                                                                        |
| [루트 리뷰봇](tools/root-review/)          | Mac의 `launchd`가 2분마다 열린 PR을 조회합니다. 작성자의 일반 PR과 새 커밋을 감지하면 로컬 Codex가 이슈, 변경 코드, 기존 논의와 CI 결과를 검토합니다. Draft는 제외합니다.                |
| [GitHub App](tools/root-review/github.ts)  | `mojong-root-reviewer[bot]`이 변경된 줄에 근거와 질문을 남깁니다. 미해결 P0, P1이 있거나 검증이 부족하면 머지 추천을 보류합니다.                                                         |
| 작성자                                     | 지적을 재현하고 수정하거나 판단 근거를 답글로 남깁니다. 최종 변경과 검사를 확인한 뒤 직접 병합하고, 배포 버전에는 [태그와 릴리즈](https://github.com/yuncic/mojong/releases)를 남깁니다. |

예를 들어 [v1.1.1 배포 PR](https://github.com/yuncic/mojong/pull/23)은 CI를 통과했지만, 버전 한 줄의 변경만으로는 실제 제출한 ZIP의 권한이나 스토어 심사 상태를 알 수 없었습니다. [리뷰봇의 질문](https://github.com/yuncic/mojong/pull/23#discussion_r5016381805)에 [ZIP 해시, 접근 대상과 심사 접수 결과](https://github.com/yuncic/mojong/pull/23#discussion_r5016409701)를 남겨 코드 밖에서 확인한 내용도 추적할 수 있게 했습니다.

## 로컬에서 실행하기

개발 환경은 Node.js 22.19.0과 pnpm 11.20.0 기준입니다. WXT가 React 진입점과 Manifest V3 빌드를 관리합니다.

```sh
pnpm install --frozen-lockfile
pnpm build:guest
```

Chrome에서 `chrome://extensions`를 열고 개발자 모드를 켠 뒤 **압축해제된 확장 프로그램을 로드합니다**에서 `.output/chrome-mv3-guest` 폴더를 선택하세요. `guest`는 실제 웹 탭에 연결하는 [빌드 모드](wxt.config.ts)입니다. 로그인 필요 여부는 각 서비스가 결정합니다.

실제 서비스에 질문을 보내지 않고 흐름을 확인하려면 아래 명령으로 로컬 테스트 탭 두 개를 사용하세요.

```sh
pnpm build
pnpm exec playwright install chromium
pnpm lab:test --discussion
```

[Playwright 테스트](tests/e2e/relay.mjs)가 테스트 서버와 브라우저를 직접 실행합니다. [단위 테스트](tests/)는 `pnpm test`로 실행할 수 있습니다.
