/* global process */
// Squash-merges a PR, updates local main and deletes the branches.
//   node scripts/dev-cycle-finish.mjs <pr> [--dry-run]
// GitHub's rules for main enforce CI and resolved conversations. This never overrides them.
// If it stops after merging, run it again to complete the cleanup.
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { ghJson, git, localChanges, main, must, parsePr, run, UsageError } from './dev-cycle-lib.mjs'

/** Tests shorten this. */
const POLL_MS = Number(process.env.DEV_CYCLE_POLL_MS ?? 2000)
const FIELDS = 'number,url,state,isDraft,isCrossRepository,baseRefName,headRefName,headRefOid,mergeCommit,mergedAt,commits,changedFiles,additions,deletions'
const read = pr => ghJson('pr', 'view', String(pr), '--json', FIELDS)
const localTip = branch => run('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]).stdout.trim()
const remoteTip = branch => git('ls-remote', 'origin', `refs/heads/${branch}`).split(/\s/)[0]

/** Another worktree that has main checked out, which would stop this one switching to it. */
function mainElsewhere() {
  const here = git('rev-parse', '--show-toplevel')
  const entry = git('worktree', 'list', '--porcelain').split('\n\n').find(text => /^branch refs\/heads\/main$/m.test(text))
  const path = entry?.match(/^worktree (.*)$/m)[1]
  return path === here ? undefined : path
}

function blockers(view) {
  const branch = view.headRefName
  const changes = localChanges()
  const dirty = [...changes.tracked, ...changes.untracked]
  const found = []
  if (view.baseRefName !== 'main') found.push(`The PR targets ${view.baseRefName}, not main.`)
  if (branch === 'main') found.push('The PR branch is main.')
  if (view.isCrossRepository) found.push('The PR comes from a fork.')
  if (dirty.length) found.push(`Uncommitted changes: ${dirty.join(', ')}`)
  const worktree = mainElsewhere()
  if (worktree) found.push(`main is checked out in another worktree: ${worktree}`)
  if (view.state === 'CLOSED') found.push('The PR is closed without merging.')
  if (view.state === 'OPEN') {
    if (view.isDraft) found.push('The PR is a draft.')
    if (git('branch', '--show-current') !== branch) found.push(`The current branch is not ${branch}.`)
    if (git('rev-parse', 'HEAD') !== view.headRefOid) found.push('The local commit differs from the PR. Push or pull first.')
  }
  return found
}

await main(async args => {
  let options
  try {
    options = parseArgs({ args, allowPositionals: true, options: { 'dry-run': { type: 'boolean' } } })
  } catch (error) {
    throw new UsageError(error.message)
  }
  const pr = parsePr(options.positionals[0])
  let view = read(pr)
  const found = blockers(view)
  if (found.length) return { outcome: 'stopped', step: 'before merging', merged: view.state === 'MERGED', problems: found, exitCode: 1 }
  if (options.values['dry-run']) return { outcome: 'clear', dryRun: true, pr, head: view.headRefOid, exitCode: 0 }

  const branch = view.headRefName
  let step = 'merge'
  try {
    if (view.state === 'OPEN') {
      must('gh', ['pr', 'merge', String(pr), '--squash', '--match-head-commit', view.headRefOid])
      for (let i = 0; i < 30 && view.state !== 'MERGED'; i++) {
        if (i) await delay(POLL_MS)
        view = read(pr)
      }
      if (view.state !== 'MERGED') throw new Error('GitHub accepted the merge but has not completed it.')
    }
    step = 'update main'
    git('switch', 'main')
    git('fetch', '--prune', 'origin')
    git('pull', '--ff-only', 'origin', 'main')
    if (!run('git', ['merge-base', '--is-ancestor', view.mergeCommit.oid, 'HEAD']).ok) throw new Error('Local main does not contain the merge commit.')

    step = 'delete local branch'
    const local = localTip(branch)
    // A squash merge hides the branch from git, so -D is needed. Check nothing was added first.
    if (local && local !== view.headRefOid) throw new Error(`${branch} has commits that were not merged.`)
    if (local) git('branch', '-D', branch)

    step = 'delete remote branch'
    // GitHub normally deletes the branch itself, moments after the merge.
    for (let i = 0; i < 5 && remoteTip(branch); i++) await delay(POLL_MS)
    const remote = remoteTip(branch)
    if (remote && remote !== view.headRefOid) throw new Error(`origin/${branch} has commits that were not merged.`)
    if (remote) git('push', `--force-with-lease=refs/heads/${branch}:${remote}`, 'origin', `:refs/heads/${branch}`)
  } catch (error) {
    // Ask again: a failed command does not prove the merge failed.
    const latest = run('gh', ['pr', 'view', String(pr), '--json', 'state', '--jq', '.state'])
    return { outcome: 'stopped', step, merged: latest.ok ? latest.stdout.trim() === 'MERGED' : 'unknown', problems: [error.message], exitCode: 1 }
  }

  const changes = localChanges()
  return {
    outcome: 'clear',
    pr, url: view.url,
    mergeCommit: view.mergeCommit.oid,
    mergedAt: view.mergedAt,
    commits: view.commits.length,
    files: view.changedFiles,
    added: view.additions,
    removed: view.deletions,
    mainMatchesOrigin: git('rev-parse', 'main') === git('rev-parse', 'origin/main'),
    localBranchDeleted: !localTip(branch),
    remoteBranchDeleted: !remoteTip(branch),
    uncommitted: [...changes.tracked, ...changes.untracked],
    issueDrafts: changes.drafts,
    exitCode: 0,
  }
})
