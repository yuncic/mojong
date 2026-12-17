import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { DATA, credential } from './github.ts'
import { instructions } from './codex.ts'

process.umask(0o077)
const label = 'com.yuncic.mojong-root-review'
const domain = 'gui/' + process.getuid!()
const plist = join(homedir(), 'Library/LaunchAgents', label + '.plist')
const codex = execFileSync('/usr/bin/which', ['codex'], { encoding: 'utf8' }).trim()
const login = spawnSync(codex, ['login', 'status'], { encoding: 'utf8' })
if (login.status !== 0 || !(login.stdout + login.stderr).includes('ChatGPT')) {
  throw new Error('Sign in to Codex with ChatGPT first')
}
for (const file of [...instructions, '/usr/bin/shlock']) {
  if (!statSync(file).isFile()) throw new Error('Missing ' + file)
}
await credential()

mkdirSync(dirname(plist), { recursive: true })
const since = join(DATA, 'since')
if (!existsSync(since)) writeFileSync(since, new Date().toISOString().slice(0, 19) + 'Z')

// Install a stable copy so branch changes never affect the running service.
const runtime = join(DATA, 'runtime')
const stage = mkdtempSync(join(DATA, 'stage-'))
const previous = join(stage, 'previous')
const next = join(stage, 'next')
mkdirSync(next)
for (const file of ['package.json', 'worker.ts', 'github.ts', 'review.ts', 'codex.ts', 'prompt.md']) {
  copyFileSync(join(import.meta.dirname, file), join(next, file))
}
const path = [dirname(codex), dirname(process.execPath), '/opt/homebrew/bin', '/usr/local/bin',
  '/usr/bin', '/bin'].join(':')
const config = {
  Label: label,
  ProgramArguments: [process.execPath, join(runtime, 'worker.ts')],
  EnvironmentVariables: { PATH: path, LANG: 'en_US.UTF-8' },
  WorkingDirectory: DATA,
  RunAtLoad: true,
  StartInterval: 120,
  StandardOutPath: join(DATA, 'activity.log'),
  StandardErrorPath: join(DATA, 'errors.log'),
}
const xml = execFileSync('/usr/bin/plutil', ['-convert', 'xml1', '-o', '-', '-'],
  { input: JSON.stringify(config) })
const oldConfig = existsSync(plist) ? readFileSync(plist) : null
const bootstrap = () => execFileSync('/bin/launchctl', ['bootstrap', domain, plist])
const service = domain + '/' + label
const active = spawnSync('/bin/launchctl', ['print', service]).status === 0
if (active) execFileSync('/bin/launchctl', ['bootout', service])
try {
  if (existsSync(runtime)) renameSync(runtime, previous)
  renameSync(next, runtime)
  writeFileSync(plist, xml)
  bootstrap()
} catch (error) {
  if (!existsSync(next)) renameSync(runtime, next)
  if (existsSync(previous)) renameSync(previous, runtime)
  if (oldConfig) writeFileSync(plist, oldConfig)
  else rmSync(plist, { force: true })
  if (active && oldConfig) bootstrap()
  throw error
}
rmSync(stage, { recursive: true })
console.log('Active since', readFileSync(since, 'utf8'))
