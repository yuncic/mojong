import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DATA, credential, pages, repository, type PullRequest } from './github.ts'
import { eligible, review } from './review.ts'

export function needsReview(key: string, sha: string) {
  if (existsSync(key) && readFileSync(key, 'utf8') === sha) return false
  const attempt = key + '.attempt'
  return !existsSync(attempt) || readFileSync(attempt, 'utf8') !== sha
    || Date.now() - statSync(attempt).mtimeMs >= 600_000
}

export function errorLabel(error: unknown) {
  // Never log the request, JWT, model output or PR body.
  if (!(error instanceof Error)) return 'Error'
  if (error instanceof TypeError && error.cause instanceof Error) {
    const cause = 'code' in error.cause ? error.cause.code : null
    if (typeof cause === 'string' && /^(E[A-Z]+|UND_ERR_[A-Z_]+)$/.test(cause)) return cause
  }
  const safe = ['Reserved review text', 'Comment outside added lines', 'Codex failed',
    'Pagination limit exceeded', 'Invalid activation time', 'Unexpected GitHub App installation']
  if (safe.includes(error.message) || /^GitHub HTTP \d+$/.test(error.message)) return error.message
  if ('code' in error && typeof error.code === 'string' && /^E[A-Z]+$/.test(error.code)) {
    return error.code
  }
  return error.name
}

async function poll() {
  const since = readFileSync(join(DATA, 'since'), 'utf8').trim()
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(since)) throw new Error('Invalid activation time')
  let api = repository(await credential())
  let refreshAt = performance.now() + 2_700_000
  for (const pr of await pages<PullRequest>(api, 'pulls')) {
    if (!eligible(pr, since)) continue
    const key = join(DATA, 'pr-' + pr.number)
    const sha = pr.head.sha
    if (!needsReview(key, sha)) continue
    try {
      if (performance.now() >= refreshAt) {
        api = repository(await credential())
        refreshAt = performance.now() + 2_700_000
      }
      writeFileSync(key + '.attempt', sha)
      if (await review(pr, since, api)) {
        writeFileSync(key, sha)
        unlinkSync(key + '.attempt')
      }
    } catch (error) {
      console.error('#' + pr.number, errorLabel(error))
    }
  }
}

if (import.meta.main) {
  process.umask(0o077)
  const lock = join(DATA, 'worker.pid')
  const result = spawnSync('/usr/bin/shlock', ['-p', String(process.pid), '-f', lock])
  if (result.error) throw result.error
  if (result.status === 0) {
    try {
      await poll()
    } catch (error) {
      console.error('poll', errorLabel(error))
      process.exitCode = 1
    } finally {
      unlinkSync(lock)
    }
  }
}
