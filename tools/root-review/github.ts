import { sign } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const DATA = join(homedir(), 'Library/Application Support/mojong-root-review')
export const OWNER = 'yuncic'
export const BOT = 'mojong-root-reviewer[bot]'
const APP_ID = 6271370
const repo = `repos/${OWNER}/mojong`

export interface PullRequest {
  number: number
  state: string
  draft: boolean
  created_at: string
  user: { login: string }
  head: { sha: string }
  base: { sha: string }
  title: string
  body: string | null
}

async function request<T>(path: string, token: string, payload?: object): Promise<T> {
  const response = await fetch('https://api.github.com/' + path, {
    signal: AbortSignal.timeout(30_000),
    redirect: 'error',
    method: payload ? 'POST' : 'GET',
    headers: {
      // A synchronous Codex run can outlive GitHub's idle connection timeout.
      Connection: 'close',
      'User-Agent': 'mojong-root-review',
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  if (!response.ok) throw new Error('GitHub HTTP ' + response.status)
  return await response.json() as T
}

function appJwt() {
  const key = join(DATA, 'app.pem')
  const stat = lstatSync(key)
  if (!stat.isFile() || (stat.mode & 0o077)) throw new Error('Expected private app.pem (0600)')
  const now = Math.floor(Date.now() / 1000)
  const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString('base64url')
  const header = encode({ alg: 'RS256', typ: 'JWT' })
  const claims = encode({ iat: now - 60, exp: now + 540, iss: String(APP_ID) })
  const message = header + '.' + claims
  const signature = sign('RSA-SHA256', Buffer.from(message), readFileSync(key))
  return message + '.' + signature.toString('base64url')
}

export async function credential(jwt = appJwt()) {
  type Installation = { id: number, app_id: number, account: { login: string } }
  const app = await request<Installation>(repo + '/installation', jwt)
  if (app.app_id !== APP_ID || app.account.login !== OWNER) {
    throw new Error('Unexpected GitHub App installation')
  }
  const grant = await request<{ token: string }>(`app/installations/${app.id}/access_tokens`, jwt, {
    repositories: ['mojong'],
    permissions: { pull_requests: 'write', issues: 'read', checks: 'read', statuses: 'read' },
  })
  if (!grant.token) throw new Error('Missing installation token')
  return grant.token
}

export function repository(token: string) {
  return <T>(path: string, payload?: object) => request<T>(repo + '/' + path, token, payload)
}
export type Api = ReturnType<typeof repository>

export async function pages<T>(api: Api, path: string) {
  const items: T[] = []
  for (let page = 1; page <= 100; page++) {
    const rows = await api<T[]>(`${path}?per_page=100&page=${page}`)
    items.push(...rows)
    if (rows.length < 100) return items
  }
  throw new Error('Pagination limit exceeded')
}

interface Run {
  id: number
  name: string
  status: string
  conclusion: string | null
  completed_at: string | null
}
interface Status { id: number, context: string, state: string }

export async function checksFor(api: Api, sha: string) {
  const root = `commits/${sha}`
  const checks = await api<{check_runs: Run[], total_count: number}>(root + '/check-runs?per_page=100')
  const status = await api<{statuses?: Status[], total_count: number, state: string}>(root + '/status')
  return {
    runs: checks.check_runs.map(({ id, name, status, conclusion, completed_at }) =>
      ({ id, name, status, conclusion, completed_at })),
    run_count: checks.total_count,
    status_count: status.total_count,
    state: status.total_count ? status.state : null,
    statuses: (status.statuses ?? []).map(({ id, context, state }) => ({ id, context, state })),
  }
}
export type Checks = Awaited<ReturnType<typeof checksFor>>
