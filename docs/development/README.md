# Development

Use the [spec index](../specs/README.md) to find the behaviour, implementation and code for a task. Use the [glossary](../glossary.md) when naming concepts.

## Planning a change

1. Read the issue for the original need and assumptions. Compare them with the app on main, its [specs](../specs/README.md) and current user requirements. If the need has disappeared, recommend closing the issue without implementation.
2. Establish the behaviour needed today. Resolve consequential uncertainties with the user. The design may differ from the issue. Keep the issue as written.
3. Record behaviour, exceptions, acceptance examples and implementation decisions in the governing specs before coding. Mark affected specs planned during work. The merged specs on main describe the current app.
4. Implement, test and review against those specs. Revisit the specs first if the design evolves. Check shared journeys and mark matching specs current in the implementing PR. Explain meaningful departures from the original idea in the PR. Issue checklists are historical context and never require reconciliation.

- [Issue workflow](../issues/AGENTS.md) explains how to prepare GitHub issues and check related work.
- [Branching guide](branching.md) covers the starting branch, prefixes and issue numbers.
- [Writing specs](../specs/AGENTS.md) explains when to update a spec and how to describe journeys, exceptions and design.

## Browser navigation

The app is intended for use as an installed PWA. For bugs confined to browser navigation, such as Back, Forward or history entries, [prepare a low-priority GitHub issue](../issues/AGENTS.md) in Markdown. Include the steps to reproduce and the expected and actual destinations. Leave the fix for separate work. These findings do not block a commit or push. During a read-only check, report them for separate issue drafting.

If the same problem affects navigation in the installed PWA or puts saved data at risk, assess that impact under the usual [change checklist](change-checklist.md).

## Working in the codebase

- [Setup and commands](../../README.md#development) covers local development, tests and the production build.
- [Coding conventions](coding-conventions.md) covers component naming, expected conflicts and unexpected UI failures.
- [Testing](testing.md) covers test data, regression checks and verification in the built PWA.
- [Google Drive setup](google-drive-setup.md) covers the OAuth client, the sync test app and checks with real accounts and devices.
- [Layer boundaries](layer-boundaries.md) explains where code belongs and which imports ESLint allows.
- [Adding a language pack](adding-a-language-pack.md) covers registration, lexicon generation and verification.

## Reviewing a change

Use the [triage guide](triage.md) to decide which findings to fix. The [optional skills](../../AGENTS.md#optional-skills) check a commit or branch and write its messages.

The [development cycle](dev-cycle.md) is one way of working. It takes a single change to `main` without supervision. Follow it only when someone explicitly asks for it. Its steps and limits do not apply to other work.

- [Change checklist](change-checklist.md) covers behaviour, accessibility, failure handling, data integrity and testing once, before pushing.
- [Review comment log](review-comments.md) records findings, decisions and checks to prevent repeat problems.
