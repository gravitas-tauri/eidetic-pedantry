# Purge local data: implementation notes

Status: planned. Design for [#93](behaviour.md).

## Boundaries

Follow the [project structure](../../PROJECT_STRUCTURE.md). The purge is an explicit whole-store administrative operation, not a series of domain events.

| Layer | Responsibility | Unchanged |
| --- | --- | --- |
| `src/core/storage` | Define a purge capability and outcomes independently of event replay, including blocked, failure and successful removal. | Event and scheduling rules |
| `src/infra/storage` | Implement atomic whole-database removal for IndexedDB and equivalent all-or-nothing semantics for memory storage; protect newer schemas. | Backup format and existing event ordering |
| `src/modules` | Provide the confirmation, progress, failure and completion UI, accessible without reading the data. | Capture, review, import and restore behaviour |
| `src/app` | Expose the journey from Home and startup failure without depending on `Services`; invalidate old services and reopen fresh storage after removal. | Offline app assets and unrelated browser storage |

## Design

- **J1.1–J1.2, E1.** Make the recovery entry available in `App.vue` even when `createServices()` fails. Normal Home links to the same confirmation. Respect the existing unsaved-note navigation guard. A backup cannot be promised from the startup error; show the specified explanation instead of navigating to a service-dependent route.
- **J1.3–J1.4, E2–E4, E7.** Provide a storage-adapter-level operation independent of `readEvents`, replay and normal service creation. Use IndexedDB database deletion rather than clearing individual stores so malformed records and all present stores are removed atomically. Inspect the database version without upgrading it and refuse newer versions; coordinate inspection and deletion so a concurrent upgrade cannot cause newer data to be removed. Do not silently downgrade, recreate or delete an unknown newer schema. A blocked deletion remains pending: `onblocked` is not a failure or cancellation, and the request must not be abandoned while reporting that nothing was removed. A failed deletion must not be reported as success.
- **J1.4, E3, E5.** Close this window's connection before deletion. On `versionchange`, other app connections must close, invalidate services and in-memory session/page state, and require reload; stale operations must fail rather than reopening storage and writing old data. Block in-app navigation while the operation is pending. Closing the page cannot cancel a deletion already issued; never promise otherwise. Browser termination may leave either the complete old database or none.
- **J1.5–J1.6, E6.** Distinguish deletion completion from reopening. Only after deletion completes, create fresh services; on reopen failure display E6, not E4. Reset the router and state so no old projections or unsaved data are reused. Announce progress, errors and completion, and focus the completion message.
- **E4, E7.** Report unexpected failures via `reportError` without logging stored content. A newer-schema refusal and a blocked request are expected conditions. Retry requires a fresh confirmation.
- **Future sync.** Keep local purge separate from remote deletion. The sync design must restore remote contents to an emptied device and must not interpret an empty local log as a request to delete remotely.

## Cost and limits

Deletion does not enumerate or replay the event log, so its work does not depend on event validation. The browser controls deletion time and can leave it blocked indefinitely by another connection. An IndexedDB failure can prevent recovery; this feature cannot repair browser-level storage corruption. IndexedDB does not make version inspection and a later delete one atomic operation, and existing older clients do not implement a purge coordination protocol. The required version protection and stale-window guarantees are unresolved; design and browser-test a cross-version protocol before implementation, or revise the behaviour rather than claiming those guarantees.

## Documents to update

- Keep [backup](../backup-data/behaviour.md), [restore](../restore-backup/behaviour.md) and the [glossary](../../glossary.md) consistent with the purge exception to append-only history.
- Include local purge and remote repopulation in the future sync specification before sync ships.

## Verification

Numbers refer to the [acceptance scenarios](behaviour.md#acceptance-scenarios).

| Scenarios | Checks |
| --- | --- |
| 1, 2, 11 | Exercise both adapters with events, settings, recovery records, empty stores and invalid stored content. Assert complete removal without replay; verify unrelated database and files remain. |
| 3, 4, 5 | Component-test startup failure, confirmation, cancel, backup navigation, keyboard focus and repeated activation. Verify no deletion before confirmation. |
| 6, 8, 12 | Browser-test two windows, an active blocking connection, delayed deletion, closing the initiating page, and stale in-memory operations. Assert pending versus success, all-or-nothing persistence and no stale write after removal. |
| 7, 9, 10 | Inject deletion and reopen failures separately; test a newer schema and a concurrent upgrade. Assert accurate messages and preservation when deletion is refused or fails. |
| 13 | Check keyboard navigation, focus, live announcements, offline use and narrow and desktop layouts. |