# Coding checklist

Review the applicable items before completing an implementation or bug fix. When a review uncovers a recurring risk, add or refine a check that applies across features.

> After every interaction, check what the person sees, what they can do next and where keyboard focus lands.

## 1. Behaviour and scope

- [ ] Does the implementation match the specification?
- [ ] Does it cover every journey and exception path in scope?
- [ ] Does it use [glossary](../glossary.md) terms consistently?
- [ ] Have you kept unrelated changes and speculative functionality out of scope?

## 2. User experience and accessibility

- [ ] **Check where focus lands** after success, failure, cancellation, navigation and any action that removes or disables a control. Give focus a useful destination when the original control becomes unavailable.
- [ ] Can the person complete the entire journey using the keyboard?
- [ ] Is the tab order logical and keyboard focus visible?
- [ ] Do controls use semantic HTML and accessible labels?
- [ ] Do screen readers announce progress, results and errors?
- [ ] Does the layout work on mobile and desktop?
- [ ] Does feedback describe what the app can confirm happened?

## 3. States and interactions

- [ ] Are loading, empty, ready, busy, success and error states handled?
- [ ] Can repeated clicks or keystrokes trigger duplicate operations?
- [ ] Can the person safely cancel, leave or retry?
- [ ] For pending writes, check in-app navigation, reload and tab close separately. Do guards clear after success, failure and unmount?
- [ ] Are controls enabled and disabled at the right times?
- [ ] Is user input preserved after a recoverable failure?
- [ ] Are stale asynchronous results ignored after navigation or unmounting?

## 4. Data integrity

- [ ] Can you account for every read, write and deletion?
- [ ] What happens if an operation fails partway through?
- [ ] Could concurrent changes cause lost or inconsistent data?
- [ ] Does review history remain append-only?
- [ ] Do notes retain content and cards retain independent [schedules](../specs/scheduling/implementation.md) rebuildable from the event log?
- [ ] Does [restore](../specs/restore-backup/implementation.md) validate the merged log by replaying it before committing?
- [ ] Do [storage migrations](../specs/local-storage/implementation.md) account for separate database, event and [file format](../specs/file-formats/implementation.md) versions?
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
- [ ] Do Vue components use PascalCase, TypeScript functions camelCase and composables the `useXxx` convention?
- [ ] Is domain logic independent of UI and infrastructure?
- [ ] Are existing interfaces and utilities reused where appropriate?
- [ ] Are components and functions small and focused?
- [ ] Does the app check browser capabilities before relying on them?
- [ ] Does the feature work offline where required?
- [ ] Have you considered performance and memory use with realistic data volumes?

## 7. Testing and verification

- [ ] Does each acceptance scenario have a test?
- [ ] Do tests cover failure paths and boundary conditions?
- [ ] Do tests verify what must remain unchanged?
- [ ] Do interaction tests assert where focus lands and which controls remain available?
- [ ] For a bug fix, did the regression test fail before the fix and pass afterwards?
- [ ] Have the applicable tests, lint, type checks and builds passed?
- [ ] Before committing UI changes, run `npm run build` and then `npm run preview`. Open the printed URL at `/eidetic-pedantry/` and exercise the changed behaviour in the built PWA. Share the URL and leave the preview running for manual testing.
- [ ] Have you reported the commands run and any checks skipped?

## 8. Before finishing

- [ ] Are the relevant specifications and glossary up to date?
- [ ] Does each specification's status reflect the implementation?
- [ ] Have you reviewed the complete diff as you would someone else's pull request?
- [ ] Have you checked for unintended files, debugging code and unrelated changes?
- [ ] Have you disclosed outstanding limitations and assumptions?
