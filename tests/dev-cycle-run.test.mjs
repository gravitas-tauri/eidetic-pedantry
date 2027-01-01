/* global process */
// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const runner = resolve('scripts/dev-cycle-run.mjs')

// Stands in for Air. Each launch takes the next behaviour in FAKE_SESSIONS.
const fakeAir = `#!${process.execPath}
const { execFileSync } = require('node:child_process')
const { appendFileSync, existsSync, readFileSync, writeFileSync } = require('node:fs')
const args = process.argv.slice(2)
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const launches = process.env.FAKE_ROOT + '/launches'
const count = existsSync(launches) ? readFileSync(launches, 'utf8').trim().split('\\n').length : 0
if (args[0] === 'whoami' && process.env.FAKE_WHOAMI) { console.error(process.env.FAKE_WHOAMI); process.exit(3) }
else if (args[0] === 'whoami') console.log('agent: claude\\nsession: local:caller')
else if (args[1] === 'list') console.log(JSON.stringify({ items: [{ resource: 'local:' + count, _meta: { 'x-air-ij': { activity: process.env.FAKE_ACTIVITY || 'PROCESSING' } } }] }))
else {
  const kind = process.env.FAKE_SESSIONS.split(',')[count]
  if (kind === 'refuse') { console.log('{"code":"MODEL_UNAVAILABLE"}'); process.exit(3) }
  appendFileSync(launches, JSON.stringify(args) + '\\n')
  const file = args.at(-1).match(/write this JSON to (\\S+):/)[1]
  const pr = count + 1
  const result = value => writeFileSync(file, JSON.stringify(value))
  const merge = mergedAt => {
    writeFileSync('a.md', 'change ' + pr + '\\n')
    git('commit', '-am', 'Change'); git('push', 'origin', 'main')
    writeFileSync(process.env.FAKE_ROOT + '/pr-' + pr, JSON.stringify({ state: 'MERGED', baseRefName: 'main', mergedAt, mergeCommit: { oid: git('rev-parse', 'HEAD') } }))
  }
  if (kind === 'merge' || kind === 'dirty') merge(new Date().toISOString())
  if (kind === 'old') merge('2020-01-01T00:00:00Z')
  if (kind === 'dirty') writeFileSync('left.txt', 'x')
  if (kind === 'lie') writeFileSync(process.env.FAKE_ROOT + '/pr-' + pr, JSON.stringify({ state: 'OPEN', baseRefName: 'main' }))
  if (kind === 'stop') result({ outcome: 'stopped', pr: null, reason: 'Two rules conflict.' })
  else if (kind === 'broken') writeFileSync(file, '{"outcome":')
  else if (kind !== 'silent') result({ outcome: 'merged', pr, reason: null })
  console.log(JSON.stringify({ session: { localSessionId: 'local:' + pr } }))
}
`
const fakeGh = `#!${process.execPath}
const [kind, , number] = process.argv.slice(2)
if (kind === 'issue') console.log(JSON.stringify({ state: number === '9' ? 'CLOSED' : 'OPEN', title: 'A fault', url: 'https://example.test/' + number }))
else console.log(require('node:fs').readFileSync(process.env.FAKE_ROOT + '/pr-' + number, 'utf8'))
`

describe('dev-cycle-run', () => {
  let root, work, git, start
  const plan = ['--plan', 'plan.md', '--steps']

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'dev-cycle-run-'))
    work = join(root, 'work')
    const env = {
      ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
      GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com',
      DEV_CYCLE_POLL_MS: '10', DEV_CYCLE_IDLE_MS: '100', FAKE_ROOT: root, PATH: `${join(root, 'bin')}:${process.env.PATH}`,
    }
    git = (...args) => execFileSync('git', ['-C', work, ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    start = (args, sessions = '', extra = {}) => {
      const result = spawnSync(process.execPath, [runner, ...args], { cwd: work, env: { ...env, FAKE_SESSIONS: sessions, ...extra }, encoding: 'utf8' })
      return { code: result.status, ...JSON.parse(result.stdout) }
    }
    mkdirSync(join(root, 'bin'))
    for (const [name, text] of [['air-ide', fakeAir], ['gh', fakeGh]]) {
      writeFileSync(join(root, 'bin', name), text)
      chmodSync(join(root, 'bin', name), 0o755)
    }
    execFileSync('git', ['init', '--bare', '-b', 'main', join(root, 'origin.git')], { env, stdio: 'ignore' })
    execFileSync('git', ['clone', join(root, 'origin.git'), work], { env, stdio: 'ignore' })
    writeFileSync(join(work, 'a.md'), 'one\n')
    writeFileSync(join(work, '.gitignore'), '/docs/development/cycle-reports/\n')
    writeFileSync(join(work, 'plan.md'), '| Step | Change |\n| --- | --- |\n| 01 | One |\n| 02 | Two |\n| 03 | Three |\n| 04 | Four |\n| 04 | Again |\n')
    git('add', '.'); git('commit', '-m', 'Start'); git('push', 'origin', 'HEAD:main')
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  const launches = () => existsSync(join(root, 'launches')) ? readFileSync(join(root, 'launches'), 'utf8').trim().split('\n').map(line => JSON.parse(line)) : []

  it('runs each step in its own session, in order, with the default model', () => {
    const result = start([...plan, '01-02'], 'merge,merge')
    expect(result).toMatchObject({ code: 0, outcome: 'clear', agent: 'claude', model: 'Opus 5.6', effort: 'medium', items: [{ id: 'step-01', outcome: 'merged', pr: 1 }, { id: 'step-02', outcome: 'merged', pr: 2 }], notStarted: [] })
    expect(launches().map(args => args.at(-1).split('.')[0])).toEqual(['Implement step 01 of @plan', 'Implement step 02 of @plan'])
    expect(launches()[0].join(' ')).toContain('--session local:caller --agent claude --model Opus 5.6 --effort medium')
  }, 30_000)

  it('runs issues with the chosen agent', () => {
    expect(start(['--issues', '7', '--agent', 'codex', '--model', 'gpt-6.2-sol', '--effort', 'high'], 'merge')).toMatchObject({ code: 0, items: [{ id: 'issue-7' }] })
    expect(launches()[0].join(' ')).toContain('--agent codex --model gpt-6.2-sol --effort high Implement GitHub issue #7')
  }, 30_000)

  it.each([
    ['stop', /Two rules conflict/],
    ['refuse', /MODEL_UNAVAILABLE/],
    ['lie', /does not show PR #1 merged/],
    ['old', /merged before this item started/],
    ['dirty', /Uncommitted changes: left.txt/],
  ])('stops at the first item that is not a verified merge (%s)', (kind, reason) => {
    const result = start([...plan, '01-03'], `${kind},merge,merge`)
    expect(result).toMatchObject({ code: 1, outcome: 'stopped', items: [{ id: 'step-01', outcome: 'stopped', reason: expect.stringMatching(reason) }], notStarted: ['step-02', 'step-03'] })
    expect(launches().length).toBe(kind === 'refuse' ? 0 : 1)
  }, 30_000)

  it('stops when a session goes idle, never answers or writes a broken result', () => {
    expect(start([...plan, '01'], 'silent', { FAKE_ACTIVITY: 'READY' }).items[0].reason).toMatch(/went idle/)
    expect(start([...plan, '01', '--timeout', '0.005'], 'silent,silent').items[0].reason).toMatch(/No result after/)
    expect(start([...plan, '01', '--timeout', '0.005'], ',,broken').items[0].reason).toMatch(/not valid JSON/)
  }, 30_000)

  it('starts nothing unless main is clean and level with origin', () => {
    writeFileSync(join(work, 'a.md'), 'edited\n')
    expect(start([...plan, '01'], 'merge')).toMatchObject({ code: 1, items: [{ reason: 'Uncommitted changes: a.md' }] })
    git('commit', '-am', 'Unpushed')
    expect(start([...plan, '01'], 'merge').items[0].reason).toMatch(/not level/)
    git('switch', '-c', 'feat/other')
    expect(start([...plan, '01', '--dry-run'])).toMatchObject({ code: 1, problems: [expect.stringMatching(/not main/), expect.stringMatching(/not level/)] })
    expect(launches()).toEqual([])
  }, 30_000)

  it('says to use an Air session when air-ide is missing or has no access', () => {
    const error = expect.stringMatching(/^Run this from an Air agent session/)
    expect(start([...plan, '01'], 'merge', { FAKE_WHOAMI: 'AIR_CLI_ACCESS is not set (NO_ACCESS)' })).toMatchObject({ code: 2, outcome: 'error', error })
    rmSync(join(root, 'bin', 'air-ide'))
    // Leaves out the real air-ide, which is on the path in an Air session.
    const PATH = `${join(root, 'bin')}:/usr/bin:/bin`
    expect(start([...plan, '01', '--session', 'local:given', '--dry-run'], '', { PATH })).toMatchObject({ code: 2, outcome: 'error', error })
    expect(launches()).toEqual([])
  }, 30_000)

  it('needs --session only when Air cannot tell which session is calling', () => {
    const FAKE_WHOAMI = 'Several sessions match (AMBIGUOUS_SESSION)'
    expect(start([...plan, '01'], 'merge', { FAKE_WHOAMI })).toMatchObject({ code: 2, error: expect.stringMatching(/AMBIGUOUS_SESSION/) })
    expect(start([...plan, '01', '--session', 'local:given'], 'merge', { FAKE_WHOAMI })).toMatchObject({ code: 0 })
    expect(launches()[0].join(' ')).toContain('--session local:given')
  }, 30_000)

  it.each([
    [['--issues', '9'], /not open/],
    [[...plan, '05'], /0 table rows/],
    [[...plan, '04'], /2 table rows/],
    [[...plan, '03-01'], /Cannot read/],
    [[...plan, '01,01'], /repeats/],
    [[...plan, '01', '--issues', '7'], /either/],
    [[...plan, '01', '--agent', 'other'], /claude, codex/],
    [[...plan, '01', '--model', 'gpt-6.3-astra'], /Opus 5.6/],
  ])('refuses %j before starting', (args, error) => {
    expect(start(args)).toMatchObject({ code: 2, outcome: 'usage', error: expect.stringMatching(error) })
  }, 30_000)
})
