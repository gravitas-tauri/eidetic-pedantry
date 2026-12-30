---
name: ready-for-commit
description: Verify one proposed commit in this repository before committing, including JetBrains warnings, then draft its commit message if ready. For wording alone use write-commit-message. For branch review use ready-for-pr.
---

# Check one proposed commit

Work read-only. Never correct findings, run automatic fixes, edit the review log, stage, commit or push. Do not call either readiness skill or delegate a review. Return control to the caller after one assessment.

## Establish scope

- Inspect `git status --short --branch --untracked-files=all`, `git diff --cached`, `git diff` and, when HEAD exists, `git diff HEAD`. Inspect new files separately. Check for accidental inclusions, secrets, real user data, unrelated changes and partial staging.
- Honour the specified commit scope. Otherwise consider all pending work. Identify exclusions and differences from the index. If grouping is unclear, ask before proceeding. Keep deferred issue drafts outside development-cycle commits. An empty scope has no message.
- Check the intended content against the request and applicable specs. Tests and IDE inspections see the working tree. If it differs materially from the proposed commit, verify the intended snapshot separately or report the gap. Never stage or stash to isolate it.

## Verify the proposed changes

1. Follow [IDE inspections](../../../docs/development/testing.md#ide-inspections) for every new or modified source file in scope, including tests and scripts. Account for untracked files. Report the inspected paths, findings and any gaps.
2. Follow the [testing guide](../../../docs/development/testing.md) and applicable [checklist](../../../docs/development/coding-checklist.md) items. For code, run focused tests with `npm test -- <test paths>`, lint affected files with `node_modules/.bin/eslint <paths>` and run `node_modules/.bin/vue-tsc --noEmit` for Vue or TypeScript changes. Expand checks when the risk warrants it. For documentation or skill changes, check links and exercise affected workflows. Reserve routine full-suite, build and browser verification for PR readiness.
3. Run `git diff --cached --check` and `git diff --check`. Check new untracked text files separately for whitespace errors. Attribute failures to the correct scope.
4. Recheck HEAD, the staged and unstaged patches and relevant new file contents before handing off. Report material changes as unverified. Never reuse results for a different snapshot.

## Report and return

Lead with the verdict and any blockers. Give file and line evidence, impact and suggested next steps. Summarise scope, checks, results, exclusions and skipped checks with reasons. Distinguish unavailable IDE inspections from a clean result. Explain any dismissed warnings.

Withhold readiness and wording for unresolved in-scope defects or warnings, failed applicable checks, missing required evidence or ambiguous scope. Return the findings without attempting repairs.

When ready, invoke [write-commit-message](../write-commit-message/SKILL.md) with the verified scope and results. Return its copyable draft after the report. Leave committing to the caller.
