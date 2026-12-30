// Runs the automated checks for one commit or the whole branch. Changes no source files.
//   node scripts/dev-cycle-check.mjs commit [test paths...]
//   node scripts/dev-cycle-check.mjs push
//   node scripts/dev-cycle-check.mjs fingerprint
import { existsSync } from 'node:fs'
import { fingerprint, git, localChanges, main, run, tail, UsageError } from './dev-cycle-lib.mjs'

const bin = name => `node_modules/.bin/${name}`
const isSource = path => /\.(vue|[cm]?[jt]s)$/.test(path)
const isTyped = path => /\.(vue|ts)$/.test(path)
const isProse = path => /\.(md|txt)$/.test(path) && !path.startsWith('public/')

function check(name, command, args) {
  const result = run(command, args)
  const output = `${result.stdout}\n${result.stderr}`
  const shown = [command.replace('node_modules/.bin/', ''), ...args].join(' ')
  if (!result.ok) return { name, command: shown, result: 'fail', output: tail(output) }
  const counts = tail(output, 200).split('\n').filter(line => /^\s*(Tests\s+)?\d+ passed|^\s*Tests\s+.*passed/.test(line)).map(line => line.trim())
  return { name, command: shown, result: 'pass', ...(counts.length && { counts: counts.join(', ') }) }
}

const skip = (name, reason) => ({ name, result: 'skipped', reason })

function whitespace(ranges, untracked) {
  const problems = ranges.map(range => run('git', ['diff', '--check', ...range])).filter(result => !result.ok).map(result => result.stdout || result.stderr)
  for (const path of untracked) {
    // --no-index exits non-zero for any difference, so only its output shows a problem.
    const found = run('git', ['diff', '--no-index', '--check', '--', '/dev/null', path]).stdout
    if (found) problems.push(found)
  }
  return { name: 'whitespace', command: 'git diff --check', result: problems.length ? 'fail' : 'pass', ...(problems.length && { output: tail(problems.join('\n')) }) }
}

function commitChecks(testPaths, changes) {
  const files = [...changes.tracked, ...changes.untracked]
  const source = files.filter(path => isSource(path) && existsSync(path))
  const checks = [whitespace([['HEAD']], changes.untracked)]
  if (testPaths.length) checks.push(check('tests', bin('vitest'), ['run', ...testPaths]))
  else if (source.length) checks.push(check('tests', bin('vitest'), ['related', '--run', '--passWithNoTests', ...source]))
  else checks.push(skip('tests', 'No source files changed and no test paths given'))
  checks.push(source.length ? check('lint', bin('eslint'), source) : skip('lint', 'No source files changed'))
  checks.push(files.some(isTyped) ? check('types', bin('vue-tsc'), ['--noEmit']) : skip('types', 'No Vue or TypeScript files changed'))
  return { files, checks }
}

function branchChecks(changes) {
  git('fetch', '--quiet', 'origin', 'main')
  const base = git('rev-parse', 'FETCH_HEAD')
  const [behind, ahead] = git('rev-list', '--left-right', '--count', `${base}...HEAD`).split(/\s+/).map(Number)
  const committed = git('diff', '--name-only', `${base}...HEAD`).split('\n').filter(Boolean)
  const files = [...new Set([...committed, ...changes.tracked, ...changes.untracked])]
  const checks = [whitespace([[`${base}...HEAD`], ['HEAD']], changes.untracked)]
  // Run in sequence: Playwright clears its results folder, which breaks a parallel lint.
  const suites = [
    ['tests', 'npm', ['test']],
    ['lint', 'npm', ['run', 'lint']],
    ['types and build', 'npm', ['run', 'build']],
    ['browser tests', 'npm', ['run', 'test:browser']],
  ]
  const proseOnly = files.every(isProse)
  for (const [name, command, args] of suites) checks.push(proseOnly ? skip(name, 'Documentation only') : check(name, command, args))
  return { base, behind, ahead, files, checks }
}

await main(([mode, ...paths]) => {
  if (mode === 'fingerprint' && !paths.length) return { fingerprint: fingerprint(), exitCode: 0 }
  if (mode !== 'commit' && (mode !== 'push' || paths.length)) throw new UsageError('Use: commit [test paths...] | push | fingerprint')
  const missing = paths.filter(path => !existsSync(path))
  if (missing.length) throw new UsageError(`No such test: ${missing.join(', ')}`)

  const before = fingerprint()
  const head = git('rev-parse', 'HEAD')
  const changes = localChanges()
  const { files, checks, ...branch } = mode === 'commit' ? commitChecks(paths, changes) : branchChecks(changes)
  const changedDuringRun = fingerprint() !== before
  const clear = !changedDuringRun && files.length > 0 && !branch.behind && checks.every(item => item.result !== 'fail')
  return {
    outcome: clear ? 'clear' : 'attention',
    mode, head, ...branch,
    fingerprint: before,
    changedDuringRun,
    uncommitted: [...changes.tracked, ...changes.untracked],
    partlyStaged: changes.partlyStaged,
    issueDrafts: changes.drafts,
    checks,
    ...(mode === 'commit' && { inspect: files.filter(path => isSource(path) && existsSync(path)) }),
    exitCode: clear ? 0 : 1,
  }
})
