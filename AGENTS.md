# Agent guidance

## Product principles

- Build a calm, accessible, local-first language-learning PWA for two people. Keep capture fast and review usable offline. Core features must work without an account or server. Avoid ads, coercive gamification and disruptive prompts.
- Notes hold content. Cards have independent schedules. Ordinary operations preserve append-only review history. Administrative exceptions such as purge require an explicit spec and safeguards against unintended loss.

## Working agreements

- Follow the [browser navigation guidance](docs/development/README.md#browser-navigation) during development and PR review. Defer browser-only navigation bugs to low-priority GitHub issue drafts.
- Stay within the requested scope. Work in small, reviewable increments, avoid unrelated refactors and document non-obvious decisions.
- Treat GitHub issues as reminders of a need. Establish what the app needs today, then implement and verify against the agreed [specs](docs/specs/README.md). Follow the [planning workflow](docs/development/README.md#planning-a-change). Design changes require no issue update.
- Prefer static hosting and simple, maintained dependencies. Get agreement before adding services, credentials or network dependencies.
- Flag meaningful risks to user data. Never commit secrets or real user data. Ask before destructive changes or irreversible migrations.

## Required workflows

Read and follow the relevant [development guides](docs/development/README.md).

| When | Guidance |
| --- | --- |
| Before implementing a feature, fixing a bug or editing a spec | [Spec-first rules](docs/specs/AGENTS.md) and the affected specs |
| Naming concepts in code, screens or docs | [Glossary](docs/glossary.md) |
| Creating a branch | [Branching guide](docs/development/branching.md) |
| Preparing or updating an issue | [Issue workflow](docs/issues/AGENTS.md) |
| Writing application code | [Coding conventions](docs/development/coding-conventions.md) and [layer boundaries](docs/development/layer-boundaries.md) |
| Working on language-specific rules | [Language pack guide](docs/development/adding-a-language-pack.md) |
| Writing tests or verifying changes | [Testing guide](docs/development/testing.md) |
| Before pushing a completed change | Verify all applicable items in the [change checklist](docs/development/change-checklist.md) |
| Deciding whether a finding needs a fix | [Triage guide](docs/development/triage.md) |

## Optional skills

Use these when asked, or when the way of working you were given calls for them. Each does one job and none calls another.

| Skill | Purpose |
| --- | --- |
| [ready-for-commit](.agents/skills/ready-for-commit/SKILL.md) | Run the quick automated checks on one commit. |
| [ready-for-push](.agents/skills/ready-for-push/SKILL.md) | Run every check on the branch, with an independent review, and triage the findings. |
| [write-commit-message](.agents/skills/write-commit-message/SKILL.md) | Write a commit message. |
| [write-pr-message](.agents/skills/write-pr-message/SKILL.md) | Write a PR title and body. |

## Agent responsibilities

- Prepare issue Markdown only. Never run the issue import script, including `--pull` and `--dry-run`.
- Record only external PR review comments in the [review comment log](docs/development/review-comments.md). Log comments from human reviewers and external tools such as Greptile when received or assessed, including comments pasted into chat. Include rejected findings with reasons and update existing entries for recurring feedback.
- Keep findings from implementation, testing, readiness checks and independent review agents out of the log. Report them in the task or readiness report.
- Report verification commands and results, skipped checks and outstanding limitations.
