---
name: write-pr-message
description: Draft or revise a pull request title and body for the current branch against main. Use for PR wording only. Excludes commit messages and creating or publishing PRs.
---

# Write a PR message

Read `git log --oneline origin/main..HEAD` and the complete `git diff origin/main...HEAD`. Cover the net result of the committed changes. Leave out local edits and changes later reverted. If an existing title and body are supplied, revise them only where they are inaccurate.

This skill only writes. It does not check readiness, run tests, fetch, commit, push or publish. If the branch has no commits of its own, say so and stop.

## Issues and evidence

Identify issues from the task, branch and commits. Read live issues for motivation and status. Check the agreed need against the governing specs, committed changes and verification. Explain material departures from the original idea without requiring an issue update. Include `Closes #123` automatically for each open issue fully resolved by the PR. If evidence is incomplete, spec requirements are unmet or the issue cannot be checked, omit closing language. Mention related issues only when their connection matters. Never guess an issue number or substitute a PR number.

Check the [spec index](../../../docs/specs/README.md) against the committed changes and agreed scope. Link directly to each governing behaviour or implementation spec, including unchanged specs the PR implements or restores compliance with. Identify relevant rules or journeys where useful. Verify paths against the reviewed commits. Use full GitHub file URLs on the base branch for existing files and the PR head commit for new or renamed files. Omit spec links only when no spec applies.

## Output

Return two separate copyable blocks, a plain-text title and a Markdown body. Use British English and the [project glossary](../../../docs/glossary.md).

- Use an imperative, sentence-case title without a trailing full stop. Aim for 72 characters. Use `Title (#123)` for the primary issue. Without one, use a conventional prefix such as `docs: Clarify development guidance` or `fix: Preserve unsaved notes`.
- Open with a short paragraph explaining purpose and motivation. Group meaningful outcomes into three to six concise imperative bullets, fewer for small changes. Avoid a commit-by-commit recap.
- Use short unlabelled paragraphs for relevant verification and caveats. Report only results you were given or can see in this conversation, where they apply to the committed changes. Flag significant omissions. Include breaking changes and concrete migration steps only where relevant.
- Separate sections with blank lines. Put spec links together before the final issue references and closing lines.
