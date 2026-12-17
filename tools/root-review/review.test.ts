import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { credential, BOT, OWNER, type Api } from './github.ts'
import { buildReview, discussionEntry, eligible, passed, RECOMMEND, review } from './review.ts'
import { evaluate, serialize, usageRecord, type Result } from './codex.ts'
import { errorLabel, needsReview } from './worker.ts'

const sha = 'a'.repeat(40)
const since = '2026-01-01T00:00:00Z'
const pr = {
  state: 'open', number: 7, draft: false, created_at: '2026-02-01T00:00:00Z',
  head: { sha }, base: { sha: 'base' }, user: { login: OWNER }, title: '테스트', body: 'Closes #1',
}
const files = [{ filename: 'turn.ts', patch: '@@ -4,2 +4,2 @@\n unchanged\n-old\n+new' }]
const result: Result = { verified: true, summary: '검증 결과', comments: [] }
const comment = { path: 'turn.ts', line: 5, level: 'P1', body: '재현 조건' } as const

test('실패 로그에는 정해진 오류만 노출한다', () => {
  assert.equal(errorLabel(new Error('Comment outside added lines')), 'Comment outside added lines')
  assert.equal(errorLabel(new Error('GitHub HTTP 403')), 'GitHub HTTP 403')
  assert.equal(errorLabel(new Error('GitHub HTTP 403 private')), 'Error')
  assert.equal(errorLabel(new SyntaxError('private')), 'SyntaxError')
  const cause = Object.assign(new Error('private'), { code: 'ECONNRESET' })
  assert.equal(errorLabel(new TypeError('fetch failed', { cause })), 'ECONNRESET')
})

test('완료 이벤트의 입출력 토큰만 합산하고 메시지는 제외한다', () => {
  const events = [
    { type: 'item.completed', item: 'private' },
    { type: 'turn.completed', usage: { input_tokens: 10, cached_input_tokens: 6,
      output_tokens: 4, reasoning_output_tokens: 2 } },
    { type: 'turn.completed', usage: { input_tokens: 3, output_tokens: 1 } },
  ]
  const record = usageRecord(7, sha, 0, events.map(item => JSON.stringify(item)).join('\n'))
  assert.equal(record.model, 'gpt-5.6-luna')
  assert.equal(record.usage?.total_tokens, 18)
  assert.equal(record.usage?.cached_input_tokens, 6)
  assert.ok(!JSON.stringify(record).includes('private'))
})

test('시간 초과로 사용량을 받지 못하면 null을 기록한다', () => {
  assert.equal(usageRecord(7, sha, null, 'invalid').usage, null)
})

test('활성화 이후 작성자 본인이 연 일반 PR만 처리한다', () => {
  assert.ok(eligible(pr, since))
  for (const change of [{ draft: true }, { user: { login: 'other' } },
    { created_at: since }, { state: 'closed' }]) {
    assert.ok(!eligible({ ...pr, ...change }, since))
  }
})

test('추가된 오른쪽 줄에만 COMMENT를 달고 P0/P1이면 추천하지 않는다', () => {
  for (const level of ['P0', 'P1'] as const) {
    const payload = buildReview(sha, files, { ...result, comments: [{ ...comment, level }] }, true)
    assert.equal(payload.event, 'COMMENT')
    assert.equal(payload.comments[0].side, 'RIGHT')
    assert.ok(!payload.body.includes(RECOMMEND))
  }
  assert.throws(() => buildReview(sha, files, { ...result, comments: [{ ...comment, line: 4 }] }, true))
})

function fixture() {
  const reviews: object[] = []
  const status = { total_count: 1, state: 'success' }
  const issue = { body: '완료 조건' }
  const routes: Record<string, unknown> = {
    'pulls/7': pr, 'issues/1': issue, 'pulls/7/reviews': reviews, 'pulls/7/files': files,
    'pulls/7/comments': [], 'issues/7/comments': [],
    [`commits/${sha}/check-runs`]: { check_runs: [], total_count: 0 },
    [`commits/${sha}/status`]: status,
  }
  const api: Api = async <T>(path: string, payload?: object) => {
    if (payload) {
      assert.equal(path, 'pulls/7/reviews')
      reviews.push({ ...payload, user: { login: BOT } })
    }
    return routes[path.split('?')[0]] as T
  }
  return { api, issue, status, routes, reviews }
}

test('CI 보류 중에는 중복 호출 없이 기다리고 통과 후 한 번만 재검토한다', async () => {
  const { api, status, reviews } = fixture()
  const unexpected = () => assert.fail('Codex must not run')
  status.total_count = 0
  assert.equal(await review(pr, since, api, () => result), false)
  assert.ok(!JSON.stringify(reviews).includes(RECOMMEND))
  status.total_count = 1
  status.state = 'failure'
  assert.equal(await review(pr, since, api, unexpected), false)
  assert.equal(reviews.length, 1)
  status.state = 'success'
  assert.equal(await review(pr, since, api, () => result), true)
  assert.ok(JSON.stringify(reviews[1]).includes(RECOMMEND))
  assert.equal(await review(pr, since, api, unexpected), true)
  assert.equal(reviews.length, 2)
})

test('이슈가 여러 개면 검사와 모델 검증이 통과해도 추천하지 않는다', async () => {
  for (const body of ['Closes #1\nFixes #2', 'Closes #1, resolves #2', 'Closes #1, #2']) {
    const { api, routes, reviews } = fixture()
    const multiple = { ...pr, body }
    routes['pulls/7'] = multiple
    assert.equal(await review(multiple, since, api, () => result), true)
    assert.equal(reviews.length, 1)
    assert.ok(!JSON.stringify(reviews).includes(RECOMMEND))
  }
})

test('평가 중 리뷰, 인라인 답글, 일반 댓글이 바뀌면 게시하지 않는다', async () => {
  for (const path of ['pulls/7/reviews', 'pulls/7/comments', 'issues/7/comments']) {
    const { api, routes, reviews } = fixture()
    const item = { id: 10, body: '확인', in_reply_to_id: 3 }
    routes[path] = [item]
    assert.equal(await review(pr, since, api, () => {
      item.body = 'P1 재현됨'
      return result
    }), false)
    assert.equal(reviews.length, 0)
  }
})

test('제목, 본문, HEAD, base, 이슈, 검사 변경을 감지하고 재게시를 막는다', async () => {
  const { api, issue, status, routes, reviews } = fixture()
  for (const change of [{ head: { sha: 'new' } }, { base: { sha: 'new' } },
    { title: 'new' }, { body: 'Closes #2' }, { draft: true }]) {
    routes['pulls/7'] = { ...pr, ...change }
    assert.equal(await review(pr, since, api, () => result), false)
  }
  routes['pulls/7'] = pr
  assert.equal(await review(pr, since, api, () => {
    issue.body = '수정된 조건'
    return result
  }), false)
  assert.equal(await review(pr, since, api, () => {
    status.state = 'pending'
    return result
  }), false)
  const unexpected = () => assert.fail('Codex must not run')
  assert.equal(await review(pr, since, api, unexpected), false)
  assert.equal(reviews.length, 0)
  status.state = 'success'
  assert.equal(await review(pr, since, api, () => result), true)
  assert.ok(JSON.stringify(reviews).includes(RECOMMEND))
  assert.equal(await review(pr, since, api, unexpected), true)
  assert.equal(reviews.length, 1)
})

test('GitHub App 설치 토큰은 mojong과 필요한 권한으로 제한한다', async t => {
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(new Headers(options.headers).get('connection'), 'close')
    if (url.endsWith('/installation')) {
      return Response.json({ id: 123, app_id: 6271370, account: { login: OWNER } })
    }
    assert.equal(url, 'https://api.github.com/app/installations/123/access_tokens')
    assert.deepEqual(JSON.parse(String(options.body)), {
      repositories: ['mojong'],
      permissions: { issues: 'read', checks: 'read', statuses: 'read', pull_requests: 'write' },
    })
    return Response.json({ token: 'test' })
  })
  assert.equal(await credential('fake'), 'test')
})

test('검사가 없거나 실패하거나 누락되면 추천하지 않는다', () => {
  const checks = { runs: [], run_count: 0, status_count: 0, state: null, statuses: [] }
  assert.ok(!passed(checks))
  for (const conclusion of ['success', 'failure', 'cancelled']) {
    const run = { id: 1, name: 'CI', status: 'completed', conclusion, completed_at: null }
    assert.equal(passed({ ...checks, runs: [run], run_count: 1 }), conclusion === 'success')
    assert.ok(!passed({ ...checks, runs: [run], run_count: 2 }))
  }
})

test('기존 리뷰의 위치와 답글 관계를 유지한다', () => {
  const item = { id: 23, body: 'P1', path: 'turn.ts', original_line: 5,
    original_commit_id: 'old', in_reply_to_id: 20 }
  assert.deepEqual(discussionEntry(item), { ...item, author: null })
})

test('근거나 모델의 검증이 빠지면 추천하지 않는다', () => {
  for (const verified of [true, false]) {
    assert.ok(!buildReview(sha, files, { ...result, verified }, !verified).body.includes(RECOMMEND))
  }
})

test('모델이 직접 생성한 추천 문구와 중복 방지 표시를 차단한다', () => {
  for (const body of [RECOMMEND, '<!-- mojong-root-review:']) {
    assert.throws(() => buildReview(sha, files, { ...result, summary: body }, false))
    assert.throws(() => buildReview(sha, files, { ...result, comments: [{ ...comment, body }] }, false))
  }
})

test('기존 커밋 기록과 10분 재시도 간격을 유지한다', t => {
  const dir = mkdtempSync(join(tmpdir(), 'poll-test-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const key = join(dir, 'pr-7')
  writeFileSync(key, sha)
  assert.ok(!needsReview(key, sha))
  writeFileSync(key + '.attempt', 'new')
  assert.ok(!needsReview(key, 'new'))
  assert.ok(needsReview(key, 'newer'))
  utimesSync(key + '.attempt', 0, 0)
  assert.ok(needsReview(key, 'new'))
})

test('기존 JSON 형식과 18만 자 입력 제한을 유지한다', () => {
  assert.equal(serialize({ a: '🌱,:', b: 2 }), '{"a": "🌱,:", "b": 2}')
  const large = { number: 7, sha, body: '가'.repeat(180_001) }
  assert.equal(evaluate(large).verified, false)
})
