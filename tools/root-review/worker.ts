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

function report(scope: string, error: unknown) {
  // Never log the request, JWT, model output or PR body.
  const message = error instanceof Error && /^GitHub HTTP \d+$/.test(error.message)
    ? error.message : error instanceof Error ? error.name : 'Error'
  console.error(scope, message)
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
      report('#' + pr.number, error)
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
      report('poll', error)
      process.exitCode = 1
    } finally {
      unlinkSync(lock)
    }
  }
}
