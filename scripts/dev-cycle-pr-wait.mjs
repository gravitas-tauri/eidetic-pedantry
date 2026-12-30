// Waits for CI on the pushed commit and the first automated review. Changes nothing.
//   node scripts/dev-cycle-pr-wait.mjs <pr> [--ci-only] [--timeout <minutes>]
// Safe to run again after a timeout.
/* global process */
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { classifyChecks, generalComments, ghJson, git, main, openConversations, parsePr, run, summaryFindings, tail, UsageError } from './dev-cycle-lib.mjs'

const REVIEWER = 'coderabbitai'
/** Tests shorten this. */
const POLL_MS = Number(process.env.DEV_CYCLE_POLL_MS ?? 15_000)
/** Failed polls in a row to ride out, so a brief network fault does not end the wait. */
const MAX_FAILURES = 20
/** How long the reviewer has to pick up a PR before it counts as not reviewing. */
const REVIEW_START_MS = 3 * 60_000

function jobLog(check) {
  if (check.app?.slug !== 'github-actions') return undefined
  const log = run('gh', ['run', 'view', '--job', String(check.id), '--log-failed'])
  return log.ok ? tail(log.stdout) : `Log unavailable: ${tail(log.stderr, 3)}`
}

await main(async args => {
  let options
  try {
    options = parseArgs({ args, allowPositionals: true, options: { 'ci-only': { type: 'boolean' }, timeout: { type: 'string', default: '20' } } })
  } catch (error) {
    throw new UsageError(error.message)
  }
  const pr = parsePr(options.positionals[0])
  const minutes = Number(options.values.timeout)
  if (!(minutes > 0)) throw new UsageError('Give --timeout as a number of minutes.')
  const ciOnly = Boolean(options.values['ci-only'])
  const head = git('rev-parse', 'HEAD')
  const started = Date.now()

  function poll() {
    const view = ghJson('pr', 'view', String(pr), '--json', 'state,url,headRefOid,mergeable,reviews,comments')
    const waited = Date.now() - started
    const timedOut = waited >= minutes * 60_000
    const pushed = view.headRefOid === head
    const { check_runs: runs } = ghJson('api', `repos/{owner}/{repo}/commits/${head}/check-runs?per_page=100`)
    const hasReview = view.reviews.some(review => review.author?.login === REVIEWER)
    const state = classifyChecks(runs, REVIEWER, hasReview)
    const ciSettled = pushed && state.ciState !== 'pending'
    const reviewSettled = ciOnly || ['completed', 'incomplete'].includes(state.reviewState)
      || (state.reviewState === 'not started' && waited >= REVIEW_START_MS)
    const closed = view.state !== 'OPEN'

    if (closed || timedOut || (ciSettled && reviewSettled)) {
      const conversations = openConversations(pr)
      // Only the first wait reports summaries and general comments. They cannot be resolved, so later waits would repeat them.
      const comments = ciOnly ? [] : generalComments(view.comments, REVIEWER)
      const reviewSummaries = ciOnly ? [] : view.reviews
        .map(review => ({ author: review.author?.login ?? 'unknown', findings: summaryFindings(review.body) }))
        .filter(review => review.findings)
      const conflicts = view.mergeable === 'CONFLICTING'
      let outcome = 'clear'
      if (closed) outcome = 'closed'
      else if (state.ciState === 'fail' || conversations.length || comments.length || reviewSummaries.length || conflicts) outcome = 'attention'
      else if (!ciSettled || !reviewSettled) outcome = 'timeout'
      return {
        outcome, pr, url: view.url, head,
        pushed, conflicts,
        ci: state.ciState,
        ciFailures: state.failed.map(check => ({ name: check.name, conclusion: check.conclusion, url: check.html_url, log: jobLog(check) })),
        review: ciOnly ? 'not checked' : state.reviewState,
        reviewNote: state.reviewNote,
        conversations,
        comments,
        reviewSummaries,
        exitCode: outcome === 'clear' ? 0 : 1,
      }
    }
    return null
  }

  let connected = false
  for (let failures = 0; ;) {
    try {
      const result = poll()
      if (result) return result
      connected = true
      failures = 0
    } catch (error) {
      // A first failure usually means a wrong PR number or no sign-in, which waiting will not fix.
      if (!connected || ++failures >= MAX_FAILURES) throw error
    }
    await delay(POLL_MS)
  }
})
