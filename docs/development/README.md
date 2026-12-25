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

## Working in the codebase

- [Setup and commands](../../README.md#development) covers local development, tests and the production build.
- [Coding conventions](coding-conventions.md) covers component naming, expected conflicts and unexpected UI failures.
- [Testing](testing.md) covers test data, regression checks and verification in the built PWA.
- [Layer boundaries](layer-boundaries.md) explains where code belongs and which imports ESLint allows.
- [Adding a language pack](adding-a-language-pack.md) covers registration, lexicon generation and verification.

## Reviewing a change

- [Coding checklist](coding-checklist.md) covers accessibility, failure handling, data integrity and verification before a pull request.
- [Review comment log](review-comments.md) records findings, decisions and checks to prevent repeat problems.
