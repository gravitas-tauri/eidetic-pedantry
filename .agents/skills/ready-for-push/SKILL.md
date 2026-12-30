---
name: ready-for-push
description: Run the full check on this repository's branch before pushing, with all automated checks and one independent review against the specs and change checklist. Returns a verdict with triaged findings. Changes nothing and writes no PR text.
---

# Check the branch before pushing

Run this once all intended changes and fixes are committed, before every push to a pull request branch. Change nothing. Return after one assessment.

1. **Automated checks.** Run `node scripts/dev-cycle-check.mjs push`. It fetches `main`, reports whether the branch is behind and runs the tests, lint, build and browser tests. If anything fails, return blocked now. A review of broken code is wasted.
2. **Independent review.** Spawn one reviewer with fresh context (`fork_turns="none"`) and wait for it. It applies the checklist, so do not repeat that work yourself.
3. **Triage.** Check each finding against its evidence, add the effort and choose the outcome with the [triage guide](../../../docs/development/triage.md). Lower a rating only with evidence, and say why.
4. **Confirm nothing moved.** Run `node scripts/dev-cycle-check.mjs fingerprint`. If it differs from step 1, return blocked, because the code checked is not the code to be pushed.

## Brief the reviewer

Supply the repository location, base and head commits, the user's requirements and any issue references. Leave out the implementation conversation and your own opinion. Ask it to:

- apply the [change checklist](../../../docs/development/change-checklist.md) and the governing specs to the branch
- for UI changes, exercise the affected behaviour in the [built PWA](../../../docs/development/testing.md#run-checks), using the build from step 1
- return each fault with its location, a realistic trigger, evidence, likelihood and consequence, rated with the triage guide
- skip the automated checks, which have already passed
- work read-only, without delegating or running this skill.

**If this branch has been reviewed before**, also supply the last reviewed commit and the findings being fixed. The reviewer applies the whole checklist to the changes since then and to everything they affect. It does not search unchanged code for new findings.

If only the review log changed since the last review, skip the reviewer.

## Return

- **Verdict**: ready or blocked. Block only on a failed check, a **fix** outcome, a blocking **needs decision**, a branch behind `main`, uncommitted work, a changed fingerprint or an unavailable reviewer. Untracked issue drafts in `docs/issues/` never block.
- **Findings**: location, evidence, likelihood, consequence, effort and outcome.
- **Evidence**: reviewed commit, results, and anything skipped with the reason.
