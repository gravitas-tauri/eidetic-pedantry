# Agent guidance

These are initial defaults for review, not final architectural decisions. Use [the rough spec](docs/Language%20Flashcard%20App%20Rough%20Spec.md) as the product reference; it is a draft, so flag ambiguities and consequential trade-offs rather than silently treating every suggestion as settled.

## Product and scope

- This is a private app in active development for two users. Keep decisions proportionate to that context: avoid overengineering for unlikely, short-lived edge cases, while clearly flagging meaningful risks to user data.
- Build a calm, accessible, local-first language-learning PWA with Vue 3. Avoid ads, coercive gamification, and disruptive prompts.
- Work in small, reviewable increments. Prioritise the Phase 0 loop: capture and manage phrases, review with FSRS, local persistence, and CSV import/export. Do not implement later phases unless requested.
- Keep capture fast and the core review flow usable offline. User data belongs to the user; avoid requiring accounts or a server for core functionality.
- Preserve the distinction between notes (content) and cards (independent scheduling). Treat review history as append-only; design changes with export, recovery, and eventual sync in mind.

## Engineering defaults

- Use Vue 3 idioms and small, focused components. Prefer TypeScript for new application code; keep domain logic separate from UI and persistence.
- Put scheduling and storage behind interfaces. Prefer an established FSRS implementation over a home-grown scheduler, and keep scheduling logic deterministic and testable.
- Design language-specific data and rules so additional languages do not require rewriting the core. Do not treat AI-generated grammar as authoritative.
- Prefer simple, well-maintained dependencies and static hosting. Do not add services, credentials, or network dependencies without a clear need and agreement.
- Handle loading, empty, offline, and error states explicitly. Do not risk silent loss of user data; consider migration and backup implications when changing persisted data.
- Report unexpected UI failures with `reportError` from `src/shared/reportError.ts` and show appropriate user-facing feedback. When deliberately throwing an exception caught in the same scope, place `// noinspection ExceptionCaughtLocallyJS` immediately before the throw; handle expected conditions such as conflicts separately.
- Follow established project conventions as the codebase develops. Avoid unrelated refactors and document non-obvious decisions or setup requirements.
- Before creating or updating a GitHub issue, read and follow [the issue workflow](docs/issues/AGENTS.md). Write the Markdown files but **never** run the import script yourself.
- Follow the [spec-writing guidance](docs/specs/AGENTS.md) when writing or updating specifications. Check its spec-first rules before implementing a feature or fixing a bug.
- Check the [glossary](docs/glossary.md) before naming anything. Use its terms consistently in code, interface text and specifications. Keep one word per concept and one concept per word.
- Follow the [GitHub branching guide](docs/branching.md).

## Review comments

- Whenever you receive or assess a code review comment, including one pasted into chat, record it in the [review comment log](docs/review-comments.md) without waiting for a separate request. Check the evidence and include the source, severity if supplied, verdict, resolution or outstanding action and a concrete pre-PR check. Keep rejected findings with the reason. Update an existing entry for the same finding instead of duplicating it.

## Quality and verification

- Before completing an implementation or bug fix, review the [coding checklist](docs/coding-checklist.md) and verify all applicable items.
- Use the [shared test factories](tests/fixtures.ts) for domain objects and common event sequences. Override only values relevant to the scenario. Keep records explicit when testing their exact shape, serialization or malformed input, and keep expected results independent of the factory under test.
- Add focused tests for domain logic, scheduling, persistence and data import/export, including failure and edge cases. Keep tests deterministic and independent of network access where practical.
- Verify changed behaviour with the smallest meaningful test set, then run broader checks when warranted. Report commands run and any checks not performed; do not invent commands before tooling exists.
- Support keyboard use, semantic HTML, accessible labels and responsive layouts. Check that primary capture and review flows work on both desktop and mobile.
- Never commit secrets or real user data. Ask before making destructive changes or introducing irreversible data migrations.