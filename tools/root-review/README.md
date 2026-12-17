# 모종 루트 리뷰봇

Mac에 로그인한 동안 launchd가 2분마다 `yuncic/mojong`의 열린 PR을 조회한다. 첫 설치 시각 이후에 yuncic이 연 PR만 처리한다. Draft는 검토 준비로 전환된 뒤 처리하고, 여러 커밋이 한 번에 올라오면 최신 HEAD를 검토한다. Mac이 잠든 동안 놓친 열린 PR은 다음 실행에서 확인한다.

## 설치

1. Node.js 22.18 이상(22 LTS 기준)과 Codex CLI를 준비한다. `codex login status`에서 ChatGPT 로그인을 확인하고 `~/.codex/skills/root-code-review/`에 스킬과 참조 문서를 둔다.
2. GitHub App `mojong-root-reviewer`를 `yuncic/mojong`에만 설치한다. Pull requests는 읽기와 쓰기, Checks, Issues, Commit statuses는 읽기만 허용한다. 웹훅은 끈다.
3. 앱 소유자는 GitHub App 설정의 Credentials에서 발급한 개인 키를 저장소 밖의 `~/Library/Application Support/mojong-root-review/app.pem`에 둔다. 폴더 권한은 700, 파일 권한은 600으로 설정한다. 키 교체 시 새 키의 인증을 확인한 뒤 이전 키를 폐기한다.
4. 저장소 루트에서 `node tools/root-review/install.ts`를 실행한다. Node.js가 TypeScript를 직접 실행하므로 별도의 빌드나 런타임 패키지가 필요 없다. 설치 스크립트가 인증을 확인하고 실행 파일을 앱 데이터 폴더의 `runtime/`에 복사한다. 기존 Python 버전의 최초 감지 시각, 커밋 기록과 로그를 그대로 사용한다.

## 코드 수정과 재설치

| 파일 | 담당하는 동작 |
| --- | --- |
| `worker.ts` | 한 번의 PR 조회, 중복 실행 방지, 재시도 |
| `github.ts` | GitHub App 인증, API 요청, 검사 결과 수집 |
| `codex.ts`, `prompt.md` | 모델 설정, 루트 스킬과 리뷰 지침, 응답 형식, 토큰 집계 |
| `review.ts` | 대상 선별, 줄 번호 확인, 머지 추천 판단, 리뷰 게시 |
| `install.ts` | Mac 로그인 시 실행할 launchd 서비스 등록과 교체 |

저장소 루트에서 아래 명령으로 개발 도구를 설치하고 검증한다. 테스트는 GitHub 게시 요청과 모델 호출을 모의 처리한다.

```sh
npm --prefix tools/root-review ci --ignore-scripts
npm --prefix tools/root-review run typecheck
npm --prefix tools/root-review test
```

소스 수정 후 또는 Node.js나 Codex 실행 경로가 바뀌었을 때 `node tools/root-review/install.ts`를 다시 실행한다. 설치한 사본은 브랜치를 바꿔도 유지된다.

## 동작과 검증

- Codex에 루트 리뷰 지침, PR 설명, 연결 이슈, diff, 이전 논의와 검사 결과를 제공한다. PR 코드를 실행하지 않는다. 리뷰는 ChatGPT 계정의 Codex 사용량을 소모한다.
- 조회 주기마다 앱 서명으로 저장소 전용 설치 토큰을 발급한다. 인증이 실패하면 게시를 중단한다. Codex에는 토큰과 개인 키를 전달하지 않는다.
- 추가된 코드 줄을 검증한 뒤 `mojong-root-reviewer[bot]`으로 COMMENT 리뷰를 게시한다. 게시 전 HEAD와 기본 브랜치 커밋, Draft 여부를 다시 확인한다. 기존 개인 계정과 봇의 리뷰 표시, 로컬 커밋 기록으로 중복 게시를 방지한다.
- 미해결 P0/P1, 완료 조건과 관련 검증 결과를 확인한다. GitHub 검사 결과가 하나도 없거나 증거가 부족하면 추천을 보류한다. 검사 진행 중이거나 리뷰 도중 결과가 바뀌면 게시를 미룬다. 같은 커밋의 검토는 10분 후 재시도한다. 입력이 18만 자를 넘으면 수동 검토를 요청한다.
- 실행 기록은 `~/Library/Application Support/mojong-root-review/`의 `activity.log`와 `errors.log`에서 확인한다.
- 리뷰는 `--model gpt-5.6-luna`로 실행한다. `activity.log`의 `codex_usage` 행에 시각, PR 번호, 커밋 SHA, 지정 모델, 종료 코드와 CLI가 보고한 토큰 수를 남긴다. 총합은 입력과 출력의 합이며 캐시와 추론 토큰을 중복 합산하지 않는다. 사용량을 받지 못하면 `usage`는 `null`이다. PR 목록만 조회한 주기에는 이 행이 생기지 않는다.

## 중지

```sh
launchctl bootout "gui/$(id -u)/com.yuncic.mojong-root-review"
```

다음 로그인에도 중지하려면 `~/Library/LaunchAgents/com.yuncic.mojong-root-review.plist`를 LaunchAgents 밖으로 옮긴다.
