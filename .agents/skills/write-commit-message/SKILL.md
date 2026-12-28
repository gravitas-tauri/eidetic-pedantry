---
name: write-commit-message
description: Draft or revise a Git commit message for this repository when asked for commit wording. Excludes PR descriptions, release notes and performing a commit.
---

# Write a commit message

Honour an explicit scope or supplied patch. Otherwise cover all staged, unstaged and untracked changes in the repository. Inspect `git status --short --branch --untracked-files=all`, `git diff --cached` and `git diff`. Use `git diff HEAD` when HEAD exists to check the combined result for partially staged files. Inspect new files separately. When drafting, use read-only commands and never stage, edit or commit files.

Check for new issue files, unrelated changes and accidental inclusions. If new issues or separate work are present and the user has not already specified how to group them, briefly identify the groups and ask whether to write one message covering everything or separate messages. Wait for their choice before drafting. An explicit request to include everything in one message or to split the work settles that choice.

If the index differs materially from the requested scope, briefly flag the discrepancy outside the message and state what the draft covers. Keep temporary working-tree warnings out of the message.

Return one copyable plain-text code block per commit message. Use British English and the [project glossary](../../../docs/glossary.md).

## Title

Use an imperative verb, sentence case and no trailing full stop. Aim for 72 characters including the issue suffix or prefix.

- With a GitHub issue, use `Title (#123)`. Take the number from the request, an unambiguous issue branch or confirmed task context. Never guess or substitute a PR number or internal use-case ID.
- Without an issue, use a lowercase conventional prefix followed by an imperative summary, such as `docs: Clarify the issue workflow`, `fix: Preserve unsaved notes` or `feat: Export notes as CSV`. Choose the type that best describes the change.

## Body

Separate sections with blank lines. Omit anything that adds no useful information.

1. Explain the motivation briefly when it is unclear from the title.
2. Group meaningful changes into concise imperative bullets beginning with `- `. Avoid a file-by-file inventory.
3. Give verification results in a short unlabelled paragraph. Include only checks actually performed and significant omissions. Never infer a pass from the presence of tests.
4. Give relevant caveats in a short unlabelled paragraph. Mention breaking changes only when compatibility is affected. Include migration instructions only when someone needs to take action, with concrete steps supported by the change.
5. Mention related issues only when their connection matters. Explain the relationship briefly. Avoid automatic issue-closing keywords.

## Examples

```text
Clarify how to recover from a failed import (#123)

- Explain which rows failed validation
- Confirm that no notes were saved
```

```text
docs: Consolidate development guidance

- Move coding conventions and test guidance into dedicated guides
- Clarify who runs the issue import script

Checked relative documentation links and ran git diff --check.
```
