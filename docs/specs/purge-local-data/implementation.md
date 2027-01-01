# Purge local data: implementation notes

Status: current. [Behaviour](behaviour.md).

## Boundaries

Follow the [layer boundaries](../../development/layer-boundaries.md). The purge is an explicit whole-store administrative operation, not a series of domain events.

| Layer | Responsibility | Unchanged |
| --- | --- | --- |
| `src/core/storage` | Define a purge capability and outcomes independently of event replay, including blocked, failure and successful removal. | Event and scheduling rules |
| `src/infra/storage` | Implement atomic whole-database removal for IndexedDB and equivalent all-or-nothing semantics for memory storage. | Backup format and existing event ordering |
| `src/App.vue` | Render one dialog for confirmation, progress, failure and completion, accessible without reading the data. | Capture, review, import and restore behaviour |
| `src/app` | Expose the journey from Settings and eligible storage errors without depending on `Services`; invalidate old services and reopen fresh storage after removal. | Offline app assets and unrelated browser storage |

## Design

- **Entry and warning.** Make the recovery entry available in `App.vue` even when `createServices()` fails, and link to the same confirmation from Settings and eligible storage errors. Respect the existing unsaved-note navigation guard. A backup cannot be promised when storage cannot open; show the specified explanation instead of navigating to a service-dependent route.
- **Removal.** Provide a storage-adapter-level operation independent of `readEvents`, replay and normal service creation. Delete the local catalogue's IndexedDB database rather than clearing individual stores so malformed records and all present stores, including saved lexemes, lexicon checks, [sync records](../syncing-data/implementation.md#boundaries-and-identity-r1-r5-r6) and recovery copies, are removed atomically. A blocked deletion remains pending: `onblocked` is not a failure or cancellation, and the request must not be abandoned while reporting that nothing was removed. A failed deletion must not be reported as success.
- **Window coordination.** Close this window's connection before deletion. On `versionchange`, other app connections must close, invalidate services and in-memory session/page state, and require reload; stale operations must fail rather than reopening storage and writing old data. Block in-app navigation while the operation is pending. Closing the page cannot cancel a deletion already issued; never promise otherwise. Browser termination may leave either the complete old database or none.
- **Completion and reopening.** Distinguish deletion completion from reopening. Only after deletion completes, create fresh services; show the specified reopening failure separately from a deletion failure. Reset the router and state so no old projections or unsaved data are reused. Announce progress, errors and completion, and focus the completion message. Group the completion actions in a labelled navigation landmark, in order: Study, Import notes, Restore backup. Use the shared wrapping action row and button styles.
- **Failure and retry.** Report unexpected failures via `reportError` without logging stored content. A blocked request is an expected condition. Retry requires a fresh confirmation.
- **Sync.** Purge never contacts the provider or waits for an exchange. Closing each window's connection is what stops a running one, because an exchange never reopens storage. The fresh database holds no connection, and connecting again creates a new installation. Any [repair block](../repair-local-data/implementation.md#sync-block) goes with the database. See [lifecycle and administration](../syncing-data/implementation.md#lifecycle-and-administration-r1-r4-r5). Keep remote deletion separate.

## Cost and limits

Deletion does not enumerate or replay the event log, so its work does not depend on event validation. The browser controls deletion time and can leave it blocked indefinitely by another connection. An IndexedDB failure can prevent recovery; this feature cannot repair browser-level storage corruption. Older app versions do not participate in the current window coordination and may fail, lose work or recreate storage; no cross-version protocol is required for this short-lived transition.

## Documents to update

- Keep [backup](../backup-data/behaviour.md), [restore](../restore-backup/behaviour.md) and the [glossary](../../glossary.md) consistent with the purge exception to append-only history.
- Keep the [sync rules for administrative removal](../syncing-data/behaviour.md#r5--administrative-removal) consistent with what purge removes.

## Verification

Check the [acceptance examples](behaviour.md#acceptance-examples) alongside the tests below.

| Outcome | Checks |
| --- | --- |
| Complete removal | Exercise both adapters with events, settings, saved lexemes, lexicon checks, recovery records, empty stores and invalid stored content. Assert complete removal without replay; verify unrelated database, files and offline assets remain. |
| Sync connection | Remove the store at each point where an exchange waits for the provider, from the same and another window. Assert an empty, disconnected store after reopening and no later upload. Reject a deletion and assert that the connection and pending publication survive and recover. |
| Entry and confirmation | Component-test Settings and startup-error entry, confirmation, cancel, backup navigation, keyboard focus and repeated activation. Verify no deletion before confirmation. |
| Blocking and interruption | Browser-test two current windows, an active blocking connection, delayed deletion, closing the initiating page, and stale in-memory operations. Assert pending versus success, all-or-nothing persistence and no stale write after removal. |
| Failure and reopening | Inject deletion and reopen failures separately; assert accurate messages and preservation when deletion fails. |
| Accessibility and destinations | Check keyboard navigation, focus, live announcements, offline use and narrow and desktop layouts. At 320 CSS pixels verify all three ordered completion actions are visible without overlap or horizontal scrolling and open their destinations by keyboard and touch. |