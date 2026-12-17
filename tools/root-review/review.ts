import { isDeepStrictEqual } from 'node:util'
import { BOT, OWNER, checksFor, pages, type Api, type Checks, type PullRequest } from './github.ts'
import { evaluate, type Result } from './codex.ts'

const MARKER = '<!-- mojong-root-review:'
export const RECOMMEND = '이번 변경에서 확인한 범위에서는 이만 머지해도 괜찮을 것 같아요.'
interface Patch { filename: string, patch: string }
interface Discussion extends Record<string, unknown> {
  user?: { login: string } | null
  body?: string | null
  commit_id?: string
}

export function eligible(pr: PullRequest, since: string) {
  return pr.state === 'open' && !pr.draft && pr.created_at > since && pr.user.login === OWNER
}

export function passed(checks: Checks) {
  return Boolean(checks.run_count || checks.status_count)
    && checks.runs.length === checks.run_count
    && checks.runs.every(run => run.status === 'completed' && run.conclusion === 'success')
    && (!checks.status_count || checks.state === 'success')
}

export function discussionEntry(comment: Discussion) {
  const fields = ['id', 'body', 'commit_id', 'original_commit_id', 'in_reply_to_id',
    'pull_request_review_id', 'path', 'line', 'original_line', 'diff_hunk', 'state']
  return {
    author: comment.user?.login ?? null,
    ...Object.fromEntries(fields.filter(key => key in comment).map(key => [key, comment[key]])),
  }
}

function addedLines(patch: string) {
  const lines = new Set<number>()
  let line: number | undefined
  for (const row of patch.split('\n')) {
    const match = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(row)
    if (match) line = Number(match[1])
    else if (line !== undefined && row.startsWith('+')) lines.add(line++)
    else if (line !== undefined && row.startsWith(' ')) line++
  }
  return lines
}

export function buildReview(sha: string, files: Patch[], result: Result, evidence: boolean) {
  for (const message of [result.summary, ...result.comments.map(item => item.body)]) {
    if (message.replace(/\s/g, '').includes('이만머지해도괜찮') || message.includes(MARKER)) {
      throw new Error('Reserved review text')
    }
  }
  const allowed = new Map(files.map(file => [file.filename, addedLines(file.patch)]))
  const comments = result.comments.map(({ path, line, level, body }) => {
    if (!allowed.get(path)?.has(line)) throw new Error('Comment outside added lines')
    return { path, line, side: 'RIGHT', body: `**${level}** ${body}` }
  })
  const blocked = result.comments.some(item => item.level === 'P0' || item.level === 'P1')
  const ready = evidence && result.verified === true && !blocked
  const closing = ready ? RECOMMEND : '남은 문제나 검증 범위를 확인한 뒤 머지 여부를 판단해 주세요.'
  const body = `${MARKER}${sha} -->\n### 루트 리뷰 (${sha.slice(0, 7)})\n\n${result.summary}\n\n${closing}`
  return { commit_id: sha, event: 'COMMENT', body, comments }
}

async function readDiscussion(api: Api, number: number, reviews: Discussion[]) {
  const discussion = reviews.map(discussionEntry)
  for (const path of [`pulls/${number}/comments`, `issues/${number}/comments`]) {
    discussion.push(...(await pages<Discussion>(api, path)).map(discussionEntry))
  }
  return discussion
}

export async function review(pr: PullRequest, since: string, api: Api, analyze = evaluate) {
  const { number, title, body, head: { sha } } = pr
  const root = `pulls/${number}`
  const readReviews = () => pages<Discussion>(api, root + '/reviews')
  const reviews = await readReviews()
  const own = reviews.filter(item =>
    (item.user?.login === OWNER || item.user?.login === BOT)
    && item.commit_id === sha)
  const finalMarker = `${MARKER}${sha} -->`
  const waitingMarker = `${MARKER}${sha}:waiting-ci -->`
  if (own.some(item => item.body?.startsWith(finalMarker))) return true

  const checks = await checksFor(api, sha)
  if (checks.state === 'pending' || checks.runs.some(run => run.status !== 'completed')) return false
  const waiting = !passed(checks)
  // Poll GitHub only until checks pass. Do not repeat the initial review.
  if (waiting && own.some(item => item.body?.startsWith(waitingMarker))) return false

  const changes = await pages<Patch>(api, root + '/files')
  const files = changes.map(({ filename, patch }) => ({ filename, patch: patch || '' }))
  // Only a single local closing reference can supply complete evidence.
  const linked = /^\s*(?:closes|fixes|resolves)\s+#(\d+)\b/im.exec(body ?? '')
  const closingLines = (body ?? '').split('\n').filter(line =>
    /\b(?:close[sd]?|fix(?:es|ed)?|resolve[sd]?)\s+/i.test(line))
  const references = closingLines.join('\n').match(/#\d+\b|github\.com\/[^/\s]+\/[^/\s]+\/issues\/\d+/gi) ?? []
  const readIssue = async () => linked
    ? (await api<{ body: string | null }>('issues/' + linked[1])).body : null
  const issue = await readIssue()
  const discussion = await readDiscussion(api, number, reviews)
  const complete = references.length === 1 && Boolean(issue?.trim())
    && files.every(file => file.patch) && files.length < 3000 && !waiting
  const context = { number, sha, title, body, issue, discussion, files, checks }
  const payload = buildReview(sha, files, analyze(context), complete)
  if (waiting) payload.body = payload.body.replace(finalMarker, waitingMarker)

  // A review can take minutes. Never post against changed inputs.
  if (!isDeepStrictEqual(await readDiscussion(api, number, await readReviews()), discussion)) return false
  if (!isDeepStrictEqual(await checksFor(api, sha), checks) || await readIssue() !== issue) return false
  const latest = await api<PullRequest>(root)
  if (!eligible(latest, since) || latest.head.sha !== sha || latest.base.sha !== pr.base.sha
    || latest.body !== body || latest.title !== title) return false

  await api(root + '/reviews', payload)
  console.log(`posted #${number} ${sha.slice(0, 7)}`)
  return !waiting
}
