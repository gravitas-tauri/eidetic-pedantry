/* global process */
// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { classifyChecks, isIssueDraft, summaryFindings } from '../scripts/dev-cycle-lib.mjs'

const scripts = resolve('scripts')
const reviewer = 'coderabbitai'
const ci = (over = {}) => ({ id: 1, name: 'verify', status: 'completed', conclusion: 'success', app: { slug: 'github-actions' }, ...over })
const review = (over = {}) => ({ id: 9, name: 'CodeRabbit', status: 'completed', conclusion: 'success', app: { slug: reviewer }, output: { title: 'Finished', summary: 'Result: Success - Review completed' }, ...over })

describe('isIssueDraft', () => {
  it('accepts only issue specs directly in docs/issues', () => {
    expect(['docs/issues/BUG-11-x.md', 'docs/issues/AGENTS.md', 'docs/issues/archive/BUG-01-x.md', 'docs/issues/x.json', 'docs/x.md'].filter(isIssueDraft))
      .toEqual(['docs/issues/BUG-11-x.md'])
  })
})

describe('classifyChecks', () => {
  const ciState = runs => classifyChecks(runs, reviewer, false).ciState
  const reviewState = (runs, hasReview = false) => classifyChecks(runs, reviewer, hasReview).reviewState

  it('never treats missing or running CI as a pass', () => {
    expect(ciState([])).toBe('pending')
    expect(ciState([review()])).toBe('pending')
    expect(ciState([ci({ status: 'in_progress', conclusion: null })])).toBe('pending')
    expect(ciState([ci()])).toBe('pass')
  })

  it('uses the latest attempt of a rerun job', () => {
    expect(ciState([ci({ id: 2 }), ci({ id: 1, conclusion: 'failure' })])).toBe('pass')
    expect(ciState([ci({ id: 1 }), ci({ id: 2, conclusion: 'failure' })])).toBe('fail')
  })

  it('keeps the reviewer out of the CI result', () => {
    expect(ciState([ci(), review({ conclusion: 'cancelled' })])).toBe('pass')
  })

  it('reports a review as completed only when the reviewer says so', () => {
    expect(reviewState([review()])).toBe('completed')
    expect(reviewState([review({ output: { title: 'Skipped', summary: 'Review skipped' } })])).toBe('incomplete')
    expect(reviewState([review({ conclusion: 'cancelled' })])).toBe('incomplete')
    expect(reviewState([review({ status: 'in_progress', conclusion: null })])).toBe('pending')
    expect(reviewState([ci()])).toBe('not started')
  })

  it('does not wait for a repeat review once one has been posted', () => {
    expect(reviewState([review({ status: 'in_progress', conclusion: null })], true)).toBe('completed')
  })
})

describe('summaryFindings', () => {
  const linked = '<li><a href="https://example.test/1"><strong>Has a conversation</strong></a> <div>Repeated</div></li>'
  const prompt = '<details>\n<summary> Prompt to fix issue</summary>\n\n```\nChange a.ts\n```\n\n</details>'
  const summary = items => `<!-- generated -->\n## Review comments\n\n#### Inline Comments\n\n<details>\n<summary>&nbsp;<sub><picture><img></picture></sub> · 2</summary>\n<ol>\n${items}\n</ol>\n</details>\n\n---\n\n- [ ] Ask for a fix\n\n${prompt}\n\n<details>\n<summary>ℹ️ Review info</summary>\n\n* a.ts\n</details>`

  it('finds nothing when every item has its own conversation', () => {
    expect(summaryFindings(summary(linked))).toBe('')
    expect(summaryFindings('')).toBe('')
  })

  it('keeps items without a conversation and leaves out their fix prompts', () => {
    expect(summaryFindings(summary(`${linked}\n<li><div><strong>Only here</strong></div>\n${prompt}</li>`))).toBe('Only here')
  })

  it('keeps text in an unfamiliar layout', () => {
    expect(summaryFindings('#### Something new\n\nPlease check the import.')).toBe('Please check the import.')
  })
})

describe('in a repository', () => {
  let root, work, git, script, write, pr

  // Stands in for GitHub: merging squashes the branch onto the remote main.
  const fakeGh = `#!${process.execPath}
const { execFileSync } = require('node:child_process')
const { readFileSync, writeFileSync } = require('node:fs')
const file = process.env.FAKE_PR
const pr = JSON.parse(readFileSync(file, 'utf8'))
const args = process.argv.slice(2)
const git = (...a) => execFileSync('git', ['-C', process.env.FAKE_GITHUB, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
if (process.env.FAKE_CALLS) {
  // Fails the calls listed, counting from 1.
  const n = Number(readFileSync(process.env.FAKE_CALLS, 'utf8')) + 1
  writeFileSync(process.env.FAKE_CALLS, String(n))
  if (process.env.FAKE_FAIL.split(',').includes(String(n))) { console.error('HTTP 502'); process.exit(1) }
}
if (args[0] === 'api') {
  const done = !process.env.FAKE_CALLS || Number(readFileSync(process.env.FAKE_CALLS, 'utf8')) > 6
  const check = (id, name, slug, summary) => ({ id, name, app: { slug }, status: done ? 'completed' : 'in_progress', conclusion: done ? 'success' : null, output: { summary } })
  console.log(JSON.stringify(args[1] === 'graphql'
    ? { data: { repository: { pullRequest: { reviewThreads: { nodes: [], pageInfo: { hasNextPage: false } } } } } }
    : { check_runs: [check(1, 'verify', 'github-actions'), check(2, 'CodeRabbit', 'coderabbitai', 'Review completed')] }))
} else if (args[1] === 'merge') {
  if (process.env.FAKE_REFUSE) { console.error('Pull request is not mergeable'); process.exit(1) }
  if (args[args.indexOf('--match-head-commit') + 1] !== pr.headRefOid) process.exit(1)
  git('fetch', 'origin'); git('switch', 'main'); git('merge', '--squash', 'origin/' + pr.headRefName)
  git('commit', '-m', 'Squashed'); git('push', 'origin', 'main')
  if (!process.env.FAKE_KEEP_BRANCH) git('push', 'origin', ':' + pr.headRefName)
  Object.assign(pr, { state: 'MERGED', mergeCommit: { oid: git('rev-parse', 'HEAD') }, mergedAt: '2026-01-02T03:04:05Z' })
  writeFileSync(file, JSON.stringify(pr))
} else console.log(args.includes('--jq') ? pr.state : JSON.stringify(pr))
`

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'dev-cycle-'))
    work = join(root, 'work')
    const env = {
      ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
      GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com',
      DEV_CYCLE_POLL_MS: '10', FAKE_PR: join(root, 'pr.json'), FAKE_GITHUB: join(root, 'github'), PATH: `${join(root, 'bin')}:${process.env.PATH}`,
    }
    const inDir = dir => (...args) => execFileSync('git', ['-C', dir, ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    git = inDir(work)
    write = (path, text) => writeFileSync(join(work, path), text)
    script = (name, args, extra = {}) => {
      const result = spawnSync(process.execPath, [join(scripts, `dev-cycle-${name}.mjs`), ...args], { cwd: work, env: { ...env, ...extra }, encoding: 'utf8' })
      return { code: result.status, ...JSON.parse(result.stdout) }
    }
    mkdirSync(join(root, 'bin'))
    writeFileSync(join(root, 'bin/gh'), fakeGh)
    chmodSync(join(root, 'bin/gh'), 0o755)

    execFileSync('git', ['init', '--bare', '-b', 'main', join(root, 'origin.git')], { env, stdio: 'ignore' })
    execFileSync('git', ['clone', join(root, 'origin.git'), work], { env, stdio: 'ignore' })
    mkdirSync(join(work, 'docs/issues'), { recursive: true })
    write('a.md', 'one\n')
    git('add', '.'); git('commit', '-m', 'Start'); git('push', 'origin', 'HEAD:main')
    execFileSync('git', ['clone', join(root, 'origin.git'), join(root, 'github')], { env, stdio: 'ignore' })
    git('switch', '-c', 'doc/change')
    write('a.md', 'two\n')
    git('commit', '-am', 'Change'); git('push', 'origin', 'doc/change')
    pr = {
      number: 7, url: 'https://example.test/7', state: 'OPEN', isDraft: false, isCrossRepository: false, baseRefName: 'main',
      headRefName: 'doc/change', headRefOid: git('rev-parse', 'HEAD'), mergeCommit: null, mergedAt: null, commits: [{}], reviews: [], comments: [], mergeable: 'MERGEABLE', changedFiles: 1, additions: 1, deletions: 1,
    }
    writeFileSync(join(root, 'pr.json'), JSON.stringify(pr))
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  const branches = () => git('branch', '--format=%(refname:short)')
  const onRemote = () => git('ls-remote', '--heads', 'origin', 'doc/change')

  it.each([{}, { FAKE_KEEP_BRANCH: '1' }])('merges, updates main and deletes both branches (%o)', extra => {
    write('docs/issues/BUG-99-later.md', 'draft\n')
    const result = script('finish', ['7'], extra)
    expect(result).toMatchObject({ code: 0, outcome: 'clear', mainMatchesOrigin: true, localBranchDeleted: true, remoteBranchDeleted: true, uncommitted: [], issueDrafts: ['docs/issues/BUG-99-later.md'] })
    expect(branches()).toBe('main')
    expect(onRemote()).toBe('')
    expect(readFileSync(join(work, 'a.md'), 'utf8')).toBe('two\n')
    expect(existsSync(join(work, 'docs/issues/BUG-99-later.md'))).toBe(true)
  }, 30_000)

  it('changes nothing on a dry run', () => {
    expect(script('finish', ['7', '--dry-run'])).toMatchObject({ code: 0, dryRun: true })
    expect(JSON.parse(readFileSync(join(root, 'pr.json'), 'utf8')).state).toBe('OPEN')
    expect(branches()).toContain('doc/change')
  })

  it('stops before merging when there is uncommitted or unpushed work', () => {
    write('a.md', 'three\n')
    expect(script('finish', ['7'])).toMatchObject({ code: 1, step: 'before merging', merged: false, problems: ['Uncommitted changes: a.md'] })
    git('commit', '-am', 'Unpushed')
    expect(script('finish', ['7'])).toMatchObject({ code: 1, merged: false, problems: ['The local commit differs from the PR. Push or pull first.'] })
    expect(onRemote()).not.toBe('')
  })

  it('keeps the branch when GitHub refuses the merge', () => {
    expect(script('finish', ['7'], { FAKE_REFUSE: '1' })).toMatchObject({ code: 1, step: 'merge', merged: false })
    expect(git('branch', '--show-current')).toBe('doc/change')
    expect(onRemote()).not.toBe('')
  })

  it('keeps later local commits when resuming cleanup after a merge', () => {
    execFileSync(join(root, 'bin/gh'), ['pr', 'merge', '7', '--match-head-commit', pr.headRefOid], {
      env: { ...process.env, FAKE_PR: join(root, 'pr.json'), FAKE_GITHUB: join(root, 'github'), GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.com' },
    })
    write('a.md', 'later\n')
    git('commit', '-am', 'Later')
    expect(script('finish', ['7'])).toMatchObject({ code: 1, step: 'delete local branch', merged: true })
    expect(branches()).toContain('doc/change')
  })

  it('stops before merging when another worktree has main', () => {
    git('worktree', 'add', join(root, 'other'), 'main')
    const result = script('finish', ['7'])
    expect(result).toMatchObject({ code: 1, step: 'before merging', merged: false })
    expect(result.problems[0]).toContain('another worktree')
    git('worktree', 'remove', join(root, 'other'))
    expect(script('finish', ['7', '--dry-run']).code).toBe(0)
  })

  it('reports general comments on the first wait, but not the reviewer walkthrough', () => {
    const save = comments => writeFileSync(join(root, 'pr.json'), JSON.stringify({ ...pr, comments }))
    const walkthrough = { author: { login: reviewer }, url: 'u1', body: 'Walkthrough' }
    save([walkthrough])
    expect(script('pr-wait', ['7'])).toMatchObject({ code: 0, outcome: 'clear', ci: 'pass', review: 'completed', comments: [] })
    save([walkthrough, { author: { login: 'someone' }, url: 'u2', body: 'Hold this' }])
    expect(script('pr-wait', ['7'])).toMatchObject({ code: 1, outcome: 'attention', comments: [{ author: 'someone', url: 'u2', body: 'Hold this' }] })
    expect(script('pr-wait', ['7', '--ci-only'])).toMatchObject({ code: 0, outcome: 'clear' })
  })

  it('rides out a brief GitHub failure, but not a failure on the first call', () => {
    const FAKE_CALLS = join(root, 'calls')
    writeFileSync(FAKE_CALLS, '0')
    expect(script('pr-wait', ['7'], { FAKE_CALLS, FAKE_FAIL: '3,4' })).toMatchObject({ code: 0, outcome: 'clear' })
    writeFileSync(FAKE_CALLS, '0')
    expect(script('pr-wait', ['7'], { FAKE_CALLS, FAKE_FAIL: '1' })).toMatchObject({ code: 2, outcome: 'error' })
  })

  it('checks a prose commit, leaving drafts out and ignoring staging in the fingerprint', () => {
    write('a.md', 'three\n')
    write('new.md', 'new\n')
    write('docs/issues/BUG-99-later.md', 'draft \n')
    const result = script('check', ['commit'])
    expect(result).toMatchObject({ code: 0, outcome: 'clear', uncommitted: ['a.md', 'new.md'], issueDrafts: ['docs/issues/BUG-99-later.md'], inspect: [] })
    git('add', 'a.md', 'new.md')
    expect(script('check', ['fingerprint']).fingerprint).toBe(result.fingerprint)
    rmSync(join(work, 'new.md'))
    expect(script('check', ['fingerprint']).fingerprint).not.toBe(result.fingerprint)
    write('new.md', 'new\n')
    expect(script('check', ['fingerprint']).fingerprint).toBe(result.fingerprint)
    write('a.md', 'four\n')
    expect(script('check', ['fingerprint']).fingerprint).not.toBe(result.fingerprint)
  })

  it('finds whitespace errors in edited and new files', () => {
    write('a.md', 'three \n')
    write('new.md', 'new \n')
    const [whitespace] = script('check', ['commit']).checks
    expect(whitespace.result).toBe('fail')
    expect(whitespace.output).toContain('a.md:1')
    expect(whitespace.output).toContain('new.md:1')
  })

  it('needs attention when the branch is behind main', () => {
    const github = join(root, 'github')
    writeFileSync(join(github, 'b.md'), 'other\n')
    for (const args of [['add', '.'], ['-c', 'user.name=T', '-c', 'user.email=t@example.com', 'commit', '-m', 'Other'], ['push', 'origin', 'main']]) execFileSync('git', ['-C', github, ...args], { stdio: 'ignore' })
    expect(script('check', ['push'])).toMatchObject({ code: 1, outcome: 'attention', behind: 1, ahead: 1 })
  })
})
