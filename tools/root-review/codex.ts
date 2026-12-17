import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const MODEL = 'gpt-5.6-luna'
const skill = join(homedir(), '.codex/skills/root-code-review')
export const instructions = ['SKILL.md', 'references/patterns.md'].map(file => join(skill, file))
const levels = ['P0', 'P1', 'P2', 'P3', 'Question'] as const

export interface Result {
  summary: string
  verified: boolean
  comments: { path: string, line: number, level: typeof levels[number], body: string }[]
}

function object(properties: Record<string, object>) {
  return { type: 'object', additionalProperties: false, properties, required: Object.keys(properties) }
}

const text = { type: 'string' }
const comment = object({
  path: text, line: { type: 'integer' }, level: { type: 'string', enum: levels }, body: text,
})
const schema = object({
  comments: { type: 'array', items: comment }, summary: text, verified: { type: 'boolean' },
})

export function usageRecord(pr: number, sha: string, exitCode: number | null, stdout: string) {
  const counts: Record<string, number> = {}
  const fields = ['input_tokens', 'cached_input_tokens', 'cache_write_input_tokens',
    'output_tokens', 'reasoning_output_tokens']
  for (const line of stdout.split('\n')) {
    let event
    try { event = JSON.parse(line) } catch { continue }
    if (event?.type !== 'turn.completed') continue
    for (const field of fields) {
      const value = event.usage?.[field]
      if (Number.isSafeInteger(value) && value >= 0) counts[field] = (counts[field] ?? 0) + value
    }
  }
  if ('input_tokens' in counts && 'output_tokens' in counts) {
    counts.total_tokens = counts.input_tokens + counts.output_tokens
  }
  return {
    event: 'codex_usage', time: new Date().toISOString(), pr, sha, model: MODEL,
    exit_code: exitCode, usage: Object.keys(counts).length ? counts : null,
  }
}

// Match the existing input limit, including spaces after JSON separators and Unicode code points.
export function serialize(context: object) {
  return JSON.stringify(context).replace(/"(?:[^"\\]|\\.)*"|[:,]/g,
    part => part.length === 1 ? part + ' ' : part)
}

export function evaluate(context: { number: number, sha: string }): Result {
  const data = serialize(context)
  if (Array.from(data).length > 180_000) {
    return {
      comments: [], verified: false,
      summary: '변경과 논의가 자동 리뷰 입력 한도를 넘어 수동 검토가 필요합니다.',
    }
  }

  const rules = instructions.map(file => readFileSync(file, 'utf8')).join('\n')
  const prompt = readFileSync(new URL('./prompt.md', import.meta.url), 'utf8')
  const directory = mkdtempSync(join(tmpdir(), 'mojong-'))
  try {
    writeFileSync(join(directory, 'schema.json'), JSON.stringify(schema))
    const disabled = ['shell_tool', 'unified_exec', 'apps', 'hooks', 'multi_agent']
    const { PATH, HOME, TMPDIR, LANG } = process.env
    const run = spawnSync('codex', [
      'exec', '--model', MODEL, '--json', '--ignore-user-config', '--ephemeral',
      '--skip-git-repo-check', '--sandbox', 'read-only',
      '--output-schema', 'schema.json', '-o', 'review.json',
      ...disabled.flatMap(feature => ['--disable', feature]), '-',
    ], {
      cwd: directory, env: { PATH, HOME, TMPDIR, LANG }, encoding: 'utf8',
      input: rules + '\n' + prompt + data, timeout: 480_000, killSignal: 'SIGKILL',
      maxBuffer: 32 * 1024 * 1024,
    })
    console.log(JSON.stringify(usageRecord(context.number, context.sha, run.status, run.stdout ?? '')))
    if (run.error || run.status !== 0) throw new Error('Codex failed')
    return JSON.parse(readFileSync(join(directory, 'review.json'), 'utf8'))
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}
