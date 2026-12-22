---
name: write-pr-message
description: Draft or revise a pull request title and body for the current branch against main. Use for PR wording only. Excludes commit messages and creating or publishing PRs.
---

# Write a PR message

## Before drafting

Run these checks in order. Never merge, rebase, stage, commit, push or publish a PR.

1. Fetch the latest remote main with `git fetch origin main` and record `git rev-parse FETCH_HEAD` as the base. Run `git rev-list --left-right --count <base>...HEAD` with that SHA. If the first count is nonzero, report how many commits behind main the branch is **before giving any draft**. Stop and wait for the user to resolve it. If freshness or ancestry cannot be established, explain why and stop.
2. Check `git status --short --branch --untracked-files=all`. For any staged, unstaged or untracked changes, summarise them and ask whether to proceed with committed changes only. **Wait for explicit confirmation before drafting.** After a pause, recheck main and the working tree. Honour confirmation for the same changes. Ask again if the uncommitted changes differ materially.
3. Inspect `git log --oneline <base>..HEAD` and the complete `git diff <base>...HEAD`. Cover the net result of all branch commits, excluding local edits and changes later reverted. If the diff is empty, report that and stop.

## Issues and evidence

Identify issues from the task, branch and commits. Read relevant live GitHub issues and check each acceptance criterion against the committed changes and available verification. Include `Closes #123` automatically for each open issue fully resolved by the PR. If evidence is incomplete, criteria are unmet or the issue cannot be checked, omit closing language. Mention related issues only when their connection matters. Never guess an issue number or substitute a PR number.

## Output

Return two separate copyable blocks, a plain-text title and a Markdown body. Use British English and the [project glossary](../../../docs/glossary.md).

- Use an imperative, sentence-case title without a trailing full stop. Aim for 72 characters. Use `Title (#123)` for the primary issue. Without one, use a conventional prefix such as `docs: Clarify development guidance` or `fix: Preserve unsaved notes`.
- Open with a short paragraph explaining purpose and motivation. Group meaningful outcomes into three to six concise imperative bullets, fewer for small changes. Avoid a commit-by-commit recap.
- Use short unlabelled paragraphs for relevant verification and caveats. Report only checks actually performed that apply to the committed changes. Flag significant omissions. Include breaking changes and concrete migration steps only where relevant.
- Separate sections with blank lines. Put issue references and closing lines at the end. Keep local working-tree warnings outside the draft.
