# Coding checklist

Review the applicable items before completing an implementation or bug fix. When a review uncovers a recurring risk, add or refine a check that applies across features.

> After every interaction, check what the person sees, what they can do next and where keyboard focus lands.

## 1. Behaviour and scope

- [ ] Does the implementation match the specification?
- [ ] Does it cover every journey and exception path in scope?
- [ ] Which other screens, entry points, background jobs and indirect consumers use the changed behaviour? What must keep working in each?
- [ ] Have you checked relevant [past findings](review-comments.md) and their pre-PR checks?
- [ ] Does it use [glossary](../glossary.md) terms consistently?
- [ ] Have you kept unrelated changes and speculative functionality out of scope?

## 2. User experience and accessibility

- [ ] **Check where focus lands** after success, failure, cancellation, navigation and any action that removes or disables a control. Give focus a useful destination when the original control becomes unavailable.
- [ ] Can the person complete the entire journey using the keyboard?
- [ ] Is the tab order logical and keyboard focus visible?
- [ ] Do controls use semantic HTML and accessible labels?
- [ ] Do screen readers announce progress, results and errors?
- [ ] Have you checked controls in their actual parent layouts with inherited styles and long labels on mobile and desktop?
- [ ] Are prompts, answers, counts and explanations accurate? Can the person complete the next meaningful action?
- [ ] Does feedback describe what the app can confirm happened?

## 3. States and interactions

- [ ] Are loading, empty, ready, busy, success and error states handled?
- [ ] Can repeated clicks or keystrokes trigger duplicate operations?
- [ ] Can the person safely cancel, leave or retry?
- [ ] For pending writes, check in-app navigation, reload and tab close separately. Do guards clear after success, failure and unmount?
- [ ] Are controls enabled and disabled at the right times?
- [ ] Can the person correct a failure and retry with the draft intact and exactly one successful write?
- [ ] After a write, do affected views, caches and active sessions reflect the intended state without reloading? Does a fixed queue stay fixed?
- [ ] Have you combined states such as active filters, partial data and mixed outcomes? Do warnings survive early returns and unchanged results?
- [ ] Are stale asynchronous results ignored after navigation or unmounting?

## 4. Data integrity

- [ ] Can you account for every read, write and deletion?
- [ ] What happens if an operation fails partway through?
- [ ] Could concurrent changes cause lost or inconsistent data?
- [ ] Do preview, validation and commit apply consistent rules, including a recheck against current data before writing?
- [ ] Do reordered, repeated and overlapping inputs preserve the intended values and exclusions through merges, transformations and fallbacks? Are repeat operations safe?
- [ ] Do ordinary operations preserve append-only review history? For an administrative exception, have you verified the specified safeguards against data loss?
- [ ] Do notes retain content and cards retain independent [schedules](../specs/scheduling/implementation.md) rebuildable from the event log?
- [ ] Does [restore](../specs/restore-backup/implementation.md) validate the merged log by replaying it before committing?
- [ ] If an event type or payload changed, does the [event catalogue](../specs/event-log/implementation.md#event-catalogue) match the stored fields and replay rules? Do tests cover replay, backup round trips and restore with older and mixed versions?
- [ ] Do [storage migrations](../specs/local-storage/implementation.md) account for separate database, event and [file format](../file-formats.md) versions?
- [ ] Have you considered the effects on backup, restore and migration?
- [ ] Can the app still read existing data without losing information?

## 5. Error handling and privacy

- [ ] Are expected failures handled separately from unexpected exceptions?
- [ ] Are unexpected UI failures reported through [reportError](../../src/shared/reportError.ts)?
- [ ] Does the person know what went wrong and what to do next?
- [ ] Are personal data, file contents and credentials excluded from diagnostics?
- [ ] Are temporary resources released after success, failure and cancellation?

## 6. Architecture and maintainability

- [ ] Do responsibilities and imports follow the [layer boundaries](layer-boundaries.md)?
- [ ] Do names and error handling follow the [coding conventions](coding-conventions.md)?
- [ ] Is domain logic independent of UI and infrastructure?
- [ ] Are existing interfaces and utilities reused where appropriate?
- [ ] Are components and functions small and focused?
- [ ] Does the app check browser capabilities before relying on them?
- [ ] Does the feature work offline where required?
- [ ] Have you considered performance and memory use with realistic data volumes?

## 7. Testing and verification

- [ ] Can you tie each affected acceptance scenario to a test that reaches the changed path with the required services and conditions enabled?
- [ ] Do page or component tests exercise each affected UI entry point alongside domain and service tests?
- [ ] Would each test fail for a plausible broken implementation? Do the fixtures distinguish it from the correct outcome?
- [ ] Are expectations independent of the implementation, with exact assertions for significant identities, ordering, alternatives, counts and displayed text?
- [ ] Have you applied the relevant [conditional checks](testing.md#conditional-checks)?
- [ ] Do tests cover failure paths and boundary conditions?
- [ ] Do tests verify what must remain unchanged?
- [ ] Do interaction tests assert where focus lands and which controls remain available?
- [ ] For a bug fix, did the regression test fail before the fix and pass afterwards?
- [ ] Have the applicable tests, lint, type checks and builds passed?
- [ ] Before declaring UI changes ready for a PR, have you followed the [built PWA verification steps](testing.md#run-checks)?
- [ ] Have you reported the commands run and any checks skipped?

## 8. Before finishing

- [ ] Are the relevant specifications and glossary up to date?
- [ ] Does each specification's status reflect the implementation?
- [ ] Do changed links and anchors resolve? Do revised specs follow the [spec rules](../specs/AGENTS.md) for glossary links and issue traceability?
- [ ] Have you run [IDE inspections](testing.md#ide-inspections) on every new or modified source file, assessed warnings and reported any gaps before each commit and at PR review?
- [ ] Have you compared the full branch diff and any local work in scope with the governing specs, including their acceptance examples and exception paths?
- [ ] Have you reviewed the complete diff as you would someone else's pull request?
- [ ] Have you checked for unintended files, debugging code and unrelated changes?
- [ ] Have you disclosed outstanding limitations and assumptions?
