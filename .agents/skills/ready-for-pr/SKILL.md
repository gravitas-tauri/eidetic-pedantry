---
name: ready-for-pr
description: Check whether this repository's branch is ready for a pull request, run applicable verification and an independent review, report findings and draft PR wording when ready. For wording alone use write-pr-message.
---

# Check readiness for a pull request

## Boundaries

Work read-only. Report findings and suggested checks, then return control to the caller. Never correct findings, invoke either readiness skill or delegate corrections. Keep implementation, tests, specs and the review log unchanged.

Consult the [review log](../../../docs/development/review-comments.md) for previous gaps. Only external PR review comments qualify for logging under [AGENTS.md](../../../AGENTS.md).

Never stage, commit, push, publish, merge, rebase or run the issue import script. Preserve unrelated work. Keep reports and traceability notes in the response unless a repository workflow requires a file.

## Establish the review scope

1. Fetch `origin main` with `git fetch origin main`. Record `git rev-parse FETCH_HEAD` as the base, `git rev-parse HEAD` as the head and `git rev-list --left-right --count <base>...<head>` as the divergence. Report a stale or unknown base. Continue useful local checks but withhold readiness and PR wording until ancestry is verified and the branch is current.
2. Inspect `git status --short --branch --untracked-files=all`, the branch log, the complete three-dot diff, staged and unstaged diffs and relevant new files. Record fingerprints of both patches (include binary changes) and relevant untracked paths and contents alongside HEAD for each verification pass. Distinguish committed scope from pending changes. Include intended local work in verification and flag partial staging. Where local changes affect committed behaviour, verify the committed snapshot separately before claiming results for it.
3. Read the relevant live issues, [spec index](../../../docs/specs/README.md), governing specs and applicable development guides. Use issues for background only. A departure from an issue alone is neither a finding nor a reason to update it. Map each applicable spec rule, acceptance example and exception path to its implementation, affected consumers and verification evidence. Flag missing evidence, scope conflicts and undocumented decisions. Use the user's scope for work without an issue.

## Verify and review

Apply the current [coding checklist](../../../docs/development/coding-checklist.md) and [testing guide](../../../docs/development/testing.md), including conditional checks and relevant past findings. Run focused tests first. For application changes normally run `npm test`, `npm run lint` and `npm run build` and follow the built PWA steps for UI changes. Check whitespace with `git diff --check <base>...<head>`, `git diff --cached --check` and `git diff --check`. Check new files separately. Follow [IDE inspections](../../../docs/development/testing.md#ide-inspections) for every new or modified source file in the reviewed branch and intended local changes. Report coverage, warnings and omissions. Record which revision and local changes each result covers.

Spawn a separate reviewer with fresh context (`fork_turns="none"`). Supply only the repository location, base and head SHAs, in-scope local paths or patches, exclusions, issue references and user requirements needed to judge the work. Withhold the implementation conversation, your assessment and proposed fixes.

Ask the reviewer to read the applicable guidance, issue for context and governing specs for acceptance. Ask them to independently inspect the complete in-scope diff. Request evidence of concrete faults or missing tests with severity, file and line, reproduction or plausible failing example, and a suggested check. Include shared journeys, test effectiveness, compatibility and data integrity. Ask for explicit residual gaps if no faults emerge. The reviewer works read-only, returns findings to the parent for assessment and must not invoke this workflow recursively or delegate further.

Wait for the review. Assess each finding against the evidence. Include findings and their resolution in the readiness report. If an independent reviewer is unavailable, report the missing check and withhold readiness.

## Report and hand off

Recheck HEAD, status and patch and file fingerprints after review and after any pause. Inspect differences even if status codes are unchanged. If the reviewed scope changed materially, report the stale results and withhold readiness pending a new assessment. Report outstanding findings first, ordered by severity with evidence and next steps. Summarise spec coverage, independent review, commands, results, limitations and assumptions. Distinguish passed, failed, skipped and inapplicable checks. Explain omissions. Withhold readiness for unresolved defects, unmet criteria or missing required checks.

If findings block readiness, return the report and stop. If intended changes still need committing, identify them and stop before drafting a PR. An empty branch diff also has no PR to draft.

When the reviewed changes are committed and ready, invoke [write-pr-message](../write-pr-message/SKILL.md) and follow its current instructions in full, including its fresh base check and explicit confirmation for any remaining local edits. If the branch or scope changed, withhold the draft and report the change. Return its copyable title and body after the readiness report.
