/* global process, console */
// Runs the development cycle over several plan steps or issues, each in a new Air agent session.
//
//   npm run dev-cycle:run -- --plan <file> --steps 04-08,10 [options]
//   npm run dev-cycle:run -- --issues 206,207 [options]
//
//   --agent <name>       claude (default) or codex
//   --model <name>       one of the agent's models in AGENTS below; the first is the default
//   --effort <level>     defaults to the agent's effort in AGENTS below
//   --timeout <minutes>  limit for each item, default 120
//   --session <id>       the calling Air session, needed only if Air reports AMBIGUOUS_SESSION
//   --dry-run            check everything and show the prompts, but start nothing
//
// SPEC
//
// 1. Items run one at a time, in the order given. The list is always explicit: a plan can hold
//    manual checks between steps, which this script cannot see. End the list before one.
// 2. Each item gets a new session, which follows docs/development/dev-cycle.md for that item only.
//    Running this script authorises what that guide authorises, for each item listed.
// 3. Before the first item: every step must match one row of a committed plan, every issue must be
//    open, and the agent, model and effort must be listed.
// 4. Before each item: main must be checked out, clean and level with origin/main. Untracked issue
//    drafts are allowed, as in the cycle.
// 5. The session ends by writing a result file: { outcome: "merged" | "stopped", pr, reason }.
//    It is told that nobody will answer questions, so it must stop on ambiguity, not guess.
// 6. "merged" is checked, not trusted: GitHub must show the PR merged into main since the item
//    started, and local main must contain it and meet rule 4.
// 7. The run stops at the first item that is not merged and verified. That covers a stop, a failed
//    launch, an invalid result, the time limit, and a session idle for 30 minutes without a result.
//    Nothing is retried, skipped, undone or cleaned up. A session may still be running after a
//    time limit, so look at it in Air before starting again with the remaining items.
//
// Run it from an Air agent session, because air-ide does not work in an ordinary terminal. Do not
// use the checkout meanwhile. Progress goes to stderr and one JSON result to stdout. npm adds its
// own lines to stdout unless given --silent. Exit codes: 0 all merged, 1 stopped,
// 2 could not start. Result files are kept in the Git-ignored cycle-reports/runs folder.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { ghJson, git, localChanges, main, run, UsageError } from './dev-cycle-lib.mjs'

/** Claude models go by the name Air shows, Codex models by their id. Air refuses a name it does not offer, which stops the run. */
const AGENTS = {
  claude: { models: ['Opus 5.6', 'Sonnet 5.6'], effort: 'medium' },
  codex: { models: ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.1-terra'], effort: 'low' },
}
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']
const CYCLE = 'docs/development/dev-cycle.md'
const RUNS = 'docs/development/cycle-reports/runs'
/** Tests shorten these. */
const POLL_MS = Number(process.env.DEV_CYCLE_POLL_MS ?? 15_000)
/** Longer than the 20-minute PR wait, when a session can look idle. */
const IDLE_MS = Number(process.env.DEV_CYCLE_IDLE_MS ?? 30 * 60_000)

const log = text => console.error(`${new Date().toISOString().slice(11, 19)} ${text}`)

function readOptions(args) {
  let values
  try {
    const string = { type: 'string' }
    values = parseArgs({ args, options: { plan: string, steps: string, issues: string, agent: { ...string, default: 'claude' }, model: string, effort: string, session: string, timeout: { ...string, default: '120' }, 'dry-run': { type: 'boolean', default: false } } }).values
  } catch (error) {
    throw new UsageError(error.message)
  }
  const byPlan = Boolean(values.plan && values.steps && !values.issues)
  const byIssue = Boolean(values.issues && !values.plan && !values.steps)
  if (!byPlan && !byIssue) throw new UsageError('Give either --plan with --steps, or --issues.')
  if (!Object.hasOwn(AGENTS, values.agent)) throw new UsageError(`--agent must be one of: ${Object.keys(AGENTS).join(', ')}`)
  const known = AGENTS[values.agent]
  const model = values.model ?? known.models[0]
  const effort = values.effort ?? known.effort
  if (!known.models.includes(model)) throw new UsageError(`--model for ${values.agent} must be one of: ${known.models.join(', ')}`)
  if (!EFFORTS.includes(effort)) throw new UsageError(`--effort must be one of: ${EFFORTS.join(', ')}`)
  const minutes = Number(values.timeout)
  if (!(minutes > 0)) throw new UsageError('Give --timeout as a number of minutes.')
  return { ...values, model, effort, minutes }
}

/** Expands "04-06,9" to [4, 5, 6, 9]. */
function numbers(text, option) {
  const found = text.split(',').flatMap(part => {
    const match = part.trim().match(/^(\d+)(?:-(\d+))?$/)
    const first = Number(match?.[1])
    const last = Number(match?.[2] ?? first)
    if (!match || last < first || last - first > 99) throw new UsageError(`Cannot read "${part}" in ${option}. Use numbers and ranges, such as 04-08,10.`)
    return Array.from({ length: last - first + 1 }, (_, i) => first + i)
  })
  if (new Set(found).size !== found.length) throw new UsageError(`${option} repeats a number.`)
  return found
}

function planItems(plan, steps) {
  const path = relative(process.cwd(), plan)
  if (!run('git', ['ls-files', '--error-unmatch', '--', path]).ok) throw new UsageError(`${plan} is not a committed file in this repository.`)
  const labels = [...readFileSync(path, 'utf8').matchAll(/^\|\s*(\d+)\s*\|/gm)].map(match => match[1])
  return numbers(steps, '--steps').map(number => {
    const rows = labels.filter(label => Number(label) === number)
    if (rows.length !== 1) throw new UsageError(`${path} has ${rows.length} table rows for step ${number}. It needs exactly one.`)
    return { id: `step-${rows[0]}`, task: `Implement step ${rows[0]} of @${path}` }
  })
}

function issueItems(issues) {
  return numbers(issues, '--issues').map(number => {
    const { state, title, url } = ghJson('issue', 'view', String(number), '--json', 'state,title,url')
    if (state !== 'OPEN') throw new UsageError(`Issue #${number} is not open.`)
    return { id: `issue-${number}`, title, task: `Implement GitHub issue #${number} (${url})` }
  })
}

const promptFor = (item, resultFile) => `${item.task} using @${CYCLE}. Stop after the cycle report. DO NOT start any other step or issue.

This is an unattended run, so nobody will answer questions. If requirements are ambiguous or conflict in a way that changes the result, or the cycle says to stop, then stop. Do not guess.

As your very last action, whether you finished or stopped, write this JSON to ${resultFile}:
{"outcome": "merged" or "stopped", "pr": PR number or null, "reason": null if merged, otherwise what stopped you and what is needed}
Use "merged" only if dev-cycle-finish succeeded. Do not write the file while any work remains.`

/** Why the checkout is not ready for an item, or an empty list. */
function checkoutProblems() {
  git('fetch', '--quiet', 'origin', 'main')
  const changes = localChanges()
  const dirty = [...changes.tracked, ...changes.untracked]
  const branch = git('branch', '--show-current')
  const problems = []
  if (branch !== 'main') problems.push(`The current branch is ${branch || 'detached'}, not main.`)
  if (dirty.length) problems.push(`Uncommitted changes: ${dirty.join(', ')}`)
  if (git('rev-parse', 'HEAD') !== git('rev-parse', 'FETCH_HEAD')) problems.push('The checkout is not level with origin/main.')
  return problems
}

/** The result once it is complete. A file that is still being written does not parse. */
function readResult(path) {
  if (!existsSync(path)) return undefined
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return undefined
  }
}

/** False only when Air lists the session and says it is doing nothing. */
function isBusy(air, session) {
  const result = run('air-ide', ['session', 'list', '--json', '--session', air])
  try {
    const item = JSON.parse(result.stdout).items.find(entry => entry.resource === session)
    return !item || item._meta['x-air-ij'].activity === 'PROCESSING'
  } catch {
    return true
  }
}

/** The calling session's id. Named on every call, because Air cannot infer it once that session's turn ends. */
function callingSession(given) {
  const result = run('air-ide', ['whoami'])
  const output = (result.stderr || result.stdout).trim()
  // There is no exit status when the command is missing.
  if (result.status === null || output.includes('NO_ACCESS')) throw new Error(`Run this from an Air agent session, for example by asking the agent to run it. It does not work in an ordinary terminal. (${output})`)
  if (given) return given
  const session = result.ok && result.stdout.match(/^session: (\S+)$/m)?.[1]
  if (!session) throw new Error(`air-ide did not name this Air session: ${output}`)
  return session
}

async function waitForResult(air, session, path, minutes) {
  const started = Date.now()
  let lastBusy = started
  for (;;) {
    const result = readResult(path)
    if (result) return result
    const now = Date.now()
    if (isBusy(air, session)) lastBusy = now
    const unread = existsSync(path) ? ' Its result file is not valid JSON.' : ''
    if (now - lastBusy >= IDLE_MS) return { outcome: 'stopped', reason: `The session went idle without a result. It may be waiting for an answer.${unread}` }
    if (now - started >= minutes * 60_000) return { outcome: 'stopped', reason: `No result after ${minutes} minutes. The session may still be running.${unread}` }
    await delay(POLL_MS)
  }
}

/** Why a claimed merge cannot be confirmed, or an empty list. */
function mergeProblems(pr, started) {
  if (!Number.isInteger(pr) || pr < 1) return ['The session reported a merge without a PR number.']
  const view = ghJson('pr', 'view', String(pr), '--json', 'state,baseRefName,mergedAt,mergeCommit')
  if (view.state !== 'MERGED' || view.baseRefName !== 'main') return [`GitHub does not show PR #${pr} merged into main.`]
  // GitHub gives whole seconds, and the two clocks can differ a little.
  if (Date.parse(view.mergedAt) < started - 60_000) return [`PR #${pr} merged before this item started.`]
  const problems = checkoutProblems()
  if (!run('git', ['merge-base', '--is-ancestor', view.mergeCommit.oid, 'HEAD']).ok) problems.push(`Local main does not contain PR #${pr}.`)
  return problems
}

async function runItem(item, options, air, resultFile) {
  const before = checkoutProblems()
  if (before.length) return { outcome: 'stopped', reason: before.join(' ') }

  const started = Date.now()
  const launch = run('air-ide', ['session', 'start', '--json', '--session', air, '--agent', options.agent, '--model', options.model, '--effort', options.effort, promptFor(item, resultFile)])
  let session
  try {
    session = JSON.parse(launch.stdout).session.localSessionId
  } catch { /* A refusal has no session. */ }
  if (!launch.ok || !session) return { outcome: 'stopped', reason: `Air did not start a session: ${(launch.stdout || launch.stderr).trim()}` }
  log(`${item.id}: started ${session}`)

  try {
    const { outcome, pr = null, reason = null } = await waitForResult(air, session, resultFile, options.minutes)
    if (outcome !== 'merged') return { outcome: 'stopped', session, pr, reason: reason ?? 'The session gave no reason.' }
    const problems = mergeProblems(pr, started)
    return problems.length ? { outcome: 'stopped', session, pr, reason: problems.join(' ') } : { outcome: 'merged', session, pr, minutes: Math.round((Date.now() - started) / 60_000) }
  } catch (error) {
    return { outcome: 'stopped', session, reason: error.message }
  }
}

await main(async args => {
  const options = readOptions(args)
  const items = options.plan ? planItems(options.plan, options.steps) : issueItems(options.issues)
  const folder = join(RUNS, new Date().toISOString().slice(0, 19).replaceAll(':', ''))
  const resultFile = item => join(folder, `${item.id}.json`)
  const settings = { agent: options.agent, model: options.model, effort: options.effort }
  const air = callingSession(options.session)

  if (options['dry-run']) {
    const problems = checkoutProblems()
    return { outcome: problems.length ? 'attention' : 'clear', dryRun: true, ...settings, problems, items: items.map(item => ({ ...item, prompt: promptFor(item, resultFile(item)) })), exitCode: problems.length ? 1 : 0 }
  }

  mkdirSync(folder, { recursive: true })
  const done = []
  for (const item of items) {
    const result = await runItem(item, options, air, resultFile(item)).catch(error => ({ outcome: 'stopped', reason: error.message }))
    done.push({ id: item.id, ...result })
    log(`${item.id}: ${result.outcome}${result.pr ? ` PR #${result.pr}` : ''}${result.reason ? ` - ${result.reason}` : ''}`)
    if (result.outcome !== 'merged') break
  }
  const clear = done.length === items.length && done.at(-1).outcome === 'merged'
  return { outcome: clear ? 'clear' : 'stopped', ...settings, items: done, notStarted: items.slice(done.length).map(item => item.id), exitCode: clear ? 0 : 1 }
})
