# Agent guidance

## Product principles

- Build a calm, accessible, local-first language-learning PWA for two people. Keep capture fast and review usable offline. Core features must work without an account or server. Avoid ads, coercive gamification and disruptive prompts.
- Notes hold content. Cards have independent schedules. Ordinary operations preserve append-only review history. Administrative exceptions such as purge require an explicit spec and safeguards against unintended loss.

## Working agreements

- Stay within the requested scope. Work in small, reviewable increments, avoid unrelated refactors and document non-obvious decisions.
- Use the [spec index](docs/specs/README.md) for behaviour and design and GitHub issues for work scope and acceptance criteria. Flag conflicts with the code or between documents before making consequential decisions.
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
| Before completing an implementation or bug fix | Verify all applicable items in the [coding checklist](docs/development/coding-checklist.md) |

## Agent responsibilities

- Prepare issue Markdown only. Never run the issue import script, including `--pull` and `--dry-run`.
- Whenever you receive or assess a code review comment, including one pasted into chat, record it in the [review comment log](docs/development/review-comments.md) without waiting for a separate request.
- Report verification commands and results, skipped checks and outstanding limitations.
