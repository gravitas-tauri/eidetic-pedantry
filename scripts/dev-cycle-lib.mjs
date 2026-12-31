/* global process, console */
// Shared helpers for the dev-cycle-* scripts. See docs/development/dev-cycle.md.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, lstatSync, readlinkSync } from 'node:fs'
import { stripVTControlCharacters } from 'node:util'

/** Runs a command without a shell. Never throws for a non-zero exit. */
export function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    ...options,
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', GH_PROMPT_DISABLED: '1', GIT_TERMINAL_PROMPT: '0', ...options.env },
  })
  return {
    ok: result.status === 0,
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.error ? result.error.message : (result.stderr ?? ''),
  }
}

/** Runs a command that must succeed and returns its trimmed output. */
export function must(command, args) {
  const result = run(command, args)
  if (!result.ok) throw new Error(`${command} ${args.join(' ')}: ${tail(result.stderr || result.stdout, 20)}`)
  return result.stdout.trim()
}

export const git = (...args) => must('git', args)
export const ghJson = (...args) => JSON.parse(must('gh', args))

export function tail(text, lines = 60) {
  return stripVTControlCharacters(text).trimEnd().split('\n').slice(-lines).join('\n')
}

const nulList = text => text.split('\0').filter(Boolean)

/** An uncommitted issue spec waiting for the maintainer to import it. */
export function isIssueDraft(path) {
  return /^docs\/issues\/[^/]+\.md$/.test(path) && !/\/(AGENTS|README)\.md$/.test(path)
}

/** Local changes, with untracked issue drafts kept apart because the cycle ignores them. */
export function localChanges() {
  const tracked = nulList(run('git', ['diff', '--name-only', '-z', 'HEAD']).stdout)
  const staged = nulList(run('git', ['diff', '--cached', '--name-only', '-z']).stdout)
  const unstaged = nulList(run('git', ['diff', '--name-only', '-z']).stdout)
  const untracked = nulList(run('git', ['ls-files', '--others', '--exclude-standard', '-z']).stdout)
  return {
    tracked: [...new Set([...tracked, ...staged, ...unstaged])],
    untracked: untracked.filter(path => !isIssueDraft(path)),
    partlyStaged: staged.filter(path => unstaged.includes(path)),
    drafts: untracked.filter(isIssueDraft),
  }
}

/** Identifies the code in the working tree. Staging a file leaves it unchanged. */
export function fingerprint() {
  const hash = createHash('sha256')
  hash.update(git('rev-parse', 'HEAD'))
  const { tracked, untracked } = localChanges()
  // Hash contents, not a diff, so a new file looks the same before and after staging.
  for (const path of [...tracked, ...untracked].sort()) {
    const stat = lstatSync(path, { throwIfNoEntry: false })
    hash.update(`\0${path}\0${stat ? stat.mode : 'deleted'}\0`)
    if (stat?.isSymbolicLink()) hash.update(readlinkSync(path))
    else if (stat?.isFile()) hash.update(readFileSync(path))
  }
  return hash.digest('hex').slice(0, 16)
}

/** Splits check runs into CI results and the automated reviewer's state. */
export function classifyChecks(checkRuns, reviewer, hasReview) {
  const isReviewer = check => check.app?.slug === reviewer
  // A rerun leaves the older attempt in the list, so keep the latest of each name.
  const latest = new Map()
  for (const check of checkRuns.filter(item => !isReviewer(item))) {
    const known = latest.get(check.name)
    if (!known || check.id > known.id) latest.set(check.name, check)
  }
  const ci = [...latest.values()]
  const pending = ci.filter(check => check.status !== 'completed')
  const failed = ci.filter(check => check.status === 'completed' && !['success', 'neutral', 'skipped'].includes(check.conclusion))
  const ciState = failed.length ? 'fail' : ci.length === 0 || pending.length ? 'pending' : 'pass'

  const review = checkRuns.filter(isReviewer).sort((a, b) => b.id - a.id)[0]
  let reviewState
  if (hasReview) reviewState = 'completed'
  else if (!review) reviewState = 'not started'
  else if (review.status !== 'completed') reviewState = 'pending'
  // Success alone can also mean the reviewer declined, so look for its own wording.
  else if (review.conclusion === 'success' && /review completed/i.test(review.output?.summary ?? '')) reviewState = 'completed'
  else reviewState = 'incomplete'
  return { ciState, failed, reviewState, reviewNote: review?.output?.title ?? null }
}

/** Removes decoration, and the reviewer's fix prompts, which repeat each finding as instructions. */
function cleanComment(body) {
  return body
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<picture>[\s\S]*?<\/picture>/g, '')
    .replace(/<details>\s*<summary>[^<]*Prompt to fix[^<]*<\/summary>[\s\S]*?```[\s\S]*?```[\s\S]*?<\/details>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Findings in a review summary that have no conversation of their own, as plain text.
 * Drops only what is known to be repeated or decorative, so an unfamiliar layout is still reported.
 */
export function summaryFindings(body) {
  return cleanComment(body)
    .replace(/<li>\s*<a [\s\S]*?<\/li>/g, '') // linked items repeat a conversation
    .replace(/<summary>[^<]*Review info[^<]*<\/summary>[\s\S]*$/, '') // closing run details and file list
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !/^(#+ .*|-{3,}|[·•]?\s*\d+|- \[ \].*)$/.test(line))
    .join('\n')
}

/** Comments on the PR itself, which GitHub never requires anyone to resolve. */
export function generalComments(comments, reviewer) {
  return comments
    .filter(comment => comment.author?.login !== reviewer) // it posts only a walkthrough here
    .map(comment => ({ author: comment.author?.login ?? 'unknown', url: comment.url, body: cleanComment(comment.body) }))
    .filter(comment => comment.body)
}

/** Unresolved review conversations. */
export function openConversations(pr) {
  const query = `query($owner:String!,$name:String!,$number:Int!,$after:String){
    repository(owner:$owner,name:$name){pullRequest(number:$number){reviewThreads(first:100,after:$after){
      pageInfo{hasNextPage endCursor}
      nodes{id isResolved isOutdated path line comments(first:50){nodes{author{login} body url}}}}}}}`
  const threads = []
  let after
  do {
    const page = ghJson('api', 'graphql', '-F', 'owner={owner}', '-F', 'name={repo}', '-F', `number=${pr}`,
      ...(after ? ['-f', `after=${after}`] : []), '-f', `query=${query}`).data.repository.pullRequest.reviewThreads
    threads.push(...page.nodes)
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : undefined
  } while (after)
  return threads.filter(thread => !thread.isResolved).map(thread => ({
    id: thread.id,
    path: thread.path,
    line: thread.line,
    outdated: thread.isOutdated,
    comments: thread.comments.nodes.map(comment => ({
      author: comment.author?.login ?? 'unknown',
      url: comment.url,
      body: cleanComment(comment.body),
    })),
  }))
}

export function parsePr(value) {
  if (!/^[1-9]\d*$/.test(value ?? '')) throw new UsageError('Give the PR number.')
  return Number(value)
}

export class UsageError extends Error {}

/** Prints one JSON result. Exit codes: 0 clear, 1 needs attention, 2 could not run. */
export async function main(action) {
  try {
    process.chdir(git('rev-parse', '--show-toplevel'))
    const { exitCode, ...result } = await action(process.argv.slice(2))
    console.log(JSON.stringify(result, null, 2))
    process.exitCode = exitCode
  } catch (error) {
    console.log(JSON.stringify({ outcome: error instanceof UsageError ? 'usage' : 'error', error: error.message }, null, 2))
    process.exitCode = 2
  }
}
