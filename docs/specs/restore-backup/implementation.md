# Restore a backup: implementation notes

Status: current. [Behaviour](behaviour.md).

## Boundaries

Follow the [layer boundaries](../../development/layer-boundaries.md).

| Layer | Responsibility | Unchanged |
| --- | --- | --- |
| `src/core/events` | Throw a typed `ReplayError` from `reduceEvents` and `mergeEvents`, carrying a reason code, the event ID and any detail the reason needs, such as both deck languages. Keep the existing messages. Wrap a scheduler exception during a review as a `reviewRejected` `ReplayError`, with the original as `cause`, so a rejected review is located like any other fault rather than shown as a failure to retry. | Event models, ordering, the conflict rule, scheduler use |
| `src/core/restore` | A pure `planRestore(device, backup, scheduler)` that returns the events, settings, settings history and dictionary copies to add with the preview counts and choices, or a located problem. `verifyRestore(device, backup, expected, scheduler)` repeats comparisons and replays the merged log for storage adapters inside the write. Use `StaleRestoreError` for a changed preview and `BackupFormatError` for invalid files. | Reducer and merge semantics |
| `src/core/storage` | Add `restoreBackup(backup, expected)` to the `Storage` port. | Existing methods and their atomicity |
| `src/infra/storage` | Implement atomic `restoreBackup` in the IndexedDB and memory adapters, covering all restored data. | Existing event ordering |
| `src/infra/importExport` | Make `readJsonBackup` throw `BackupFormatError` with the path of the first invalid value, the event count when `events` is an array, and the version number when only the version is unsupported. Invalid JSON stays a `SyntaxError`. | Supported backup versions and their validation rules |
| `src/modules/restore` | The dialog, file reading, state, text for problems and results, and **Copy details**. | Backup, note importing, capture and review |
| `src/app` | Link **Restore backup** from Settings and inject storage, scheduler and the JSON reader. | Existing offline caching |

## Common log conventions

[Log operations](../../../src/core/log/index.ts) provide union in core. Union operates on one log at a time, independently of storage and input order. Compare JSON objects independently of property order and arrays in order. Event replay uses the same normalisation as merge. Merge returns detached data. Replay still validates domain references. Version 1 has no general parent metadata and plain settings have unknown ancestry.

For histories with explicit ancestry, group changes by object or setting. A known root has an empty parent list. Unknown ancestry stays unknown. Only explicit parent references remove heads. A decision cites every head it reconciles. A prerequisite orders an entry without superseding anything. Missing, repeated, cross-history parent or non-earlier references invalidate the combined history. Strictly earlier dependencies also exclude cycles.

Use the later of reported time and one millisecond after the latest direct dependency for a new dependent entry. Keep reported time separately. Reject overflow. The caller supplies only relevant dependencies. Version 2 retains conservative ordering constraints on writes and stores direct parents.

| History | Scope and responsibility |
| --- | --- |
| Notes and decks | Track edits and deletion per note or deck. A deck required by a note is a prerequisite. Features decide incompatible note edits. [Replay](../event-log/implementation.md#deck-changes-from-another-device-r1-r3) combines deck changes. |
| Lexeme links | Link, unlink and decline concern the same note's link choice, independently of its text. |
| Cards and reviews | Card creation requires its note. During [**restore**](../../glossary.md#restore) replay, track all created [**card**](../../glossary.md#card) IDs after [**event**](../../glossary.md#event) deduplication, including deleted ones. This costs O(c) space for c distinct IDs. Startup keeps ordinary replay so existing histories remain accessible. A review requires its card. Preserve independent reviews and rebuild scheduling by replay, applying each card's reviews in order of [actual review time](../scheduling/implementation.md#review-times). |
| Undo | Reference the review being undone and retain the original review. |
| Settings | Keep a separate log with one history per setting, including a complete session pair and the [visibility of each card](../study-session/implementation.md#card-visibility). Card visibility resolves without choices. Leave out a plain card state from the backup if the device already has one. |

Union sorts unique entries in O(n log n) time with O(n) space, plus duplicate content comparisons. Checking ordered dependencies takes linear time in entries and references. [Log tests](../../../tests/log.test.ts) cover union laws, branches and clocks. [Event tests](../../../tests/events.test.ts) cover version 1 compatibility. Keep the [glossary](../../glossary.md) aligned.

For conflicting settings choices, replay tagged entries and decisions by parent ID. Decisions reference the selected entry and retain its reported time. Compare the device history and choices again before writing. Sorting costs O(n log n) for n records. Test ties, future clocks, legacy imports and repeated merges. Settings history uses a separate union by record ID. Include missing records in preview and confirmation. Recheck that union under the same transaction as events and plain settings. A conflicting record stops the whole **restore**. The [file formats](../../file-formats.md) define both versions.

## Checking and preview

1. **Choose a file.** Use a native file input suggesting `.json` without rejecting other extensions. A `change` event with no file leaves the dialog unchanged.
2. **Read and validate.** Read with `File.arrayBuffer()` and decode with `new TextDecoder('utf-8', { fatal: true })`. Map decoding failures, `SyntaxError` and `BackupFormatError` to the [format problems](behaviour.md#format-problems) table: an unsupported version number gives the version text, a repeated key gives its text, `$.events[i]…` gives event `i + 1` and the field names, `$.settings.KEY` gives the key, and anything else gives the top-level text. A read rejection shows the read failure.
3. **Build the preview.** Read a consistent snapshot of events, settings, settings history and dictionary copies, then call `planRestore`:
   1. Replay the backup's events alone. Locate a `ReplayError` in the backup.
   2. Replay the device's events to count current notes. A failure here is unexpected, because every stored append was validated; report it and show the failure.
   3. Call `mergeEvents(device, backup)`, with any [deck separations](../event-log/implementation.md#decks-that-share-an-id-r1-r3) the two logs call for. Locate an ID conflict in both logs.
   4. Find a note whose [latest changes](../syncing-data/implementation.md#portable-history-r2-r3-r6) include a deletion and an edit that neither source holds together. Locate both. Two edits alone are accepted and the later one applies.
   5. Replay the merged log. Locate a `ReplayError` by looking up the event ID in the backup first, then on the device.
   6. Select missing events in file order followed by the separations, missing settings and history records, and missing or strictly newer dictionary copies. Identify settings conflicts and collect choices; include all additions in the preview and nothing-to-restore check.
4. **Keep the preview.** Keep the parsed backup and plan in dialog memory. Drop the file bytes, text, merged log and derived state once the plan is built.

Positions come from index maps of event ID to position in each source, built once per plan. Dates use `Intl.DateTimeFormat` with the person's locale and time zone.

## Writing

- **Atomic confirmation.** `restoreBackup(backup, expected)` opens one `readwrite` transaction over the stores for events, settings, settings history and dictionary copies. It rechecks all inputs, additions, choices, counts and deck separations against the confirmed plan, looks for competing deletions and replays the merged log. Abort with `StaleRestoreError` if the result changed or no longer replays. The parsed backup was already checked alone; every stored append was validated. The append-only event count catches an event added in another window even when the IDs to add are unchanged. Add selected events, settings and history records, resolved decisions, and missing or strictly newer dictionary copies together. Build setting objects with `Object.fromEntries` so a `__proto__` key stays an ordinary setting. Any exception aborts the transaction; IndexedDB commits all or none.
- **Changed preview.** On `StaleRestoreError`, rebuild the preview with the parsed backup and fresh reads, then show fresh counts or the resulting problem before any write.
- **Write failure.** Any other rejection keeps the plan and re-enables the buttons. Report it through `reportError` from `src/shared/reportError.ts`.
- **Pending work.** Guard checking and writing against re-entry. Invalidate pending work on unmount, and ignore stale completions. Block in-app navigation only while the write runs.
- **Result.** Count notes from the plan's merged replay rather than reading again. Announce the result in a persistent live region and move focus to it; offer Library or return to Settings.

`appendEvents` is not reused. The events store has no unique index on event ID and replay deduplicates identical events, so it would store a second copy of an event already present, and it does not touch settings.

## Reporting

- Read and format problems, conflicting IDs or settings history, combined-history failures and nothing to restore are expected conditions and are not reported.
- A backup replay failure, write failure and unexpected device replay failure are reported.
- Diagnostics contain the path, reason code, event kind and positions only: no note text, tags, setting keys or values, or event IDs.
- **Copy details** writes the problem report text, with full event IDs, using `navigator.clipboard.writeText`. A rejection, or a missing clipboard API, shows the message and a read-only `textarea` holding the same text with full IDs. The page focuses it and selects its contents, so copying by hand gives what **Copy details** would have copied.

## Cost and limits

A restore replays the log four times. Checking replays the backup alone, the device alone and the merged log. Writing merges again and replays the merged log once. Each merge copies and sorts the combined log, and the write first copies the backup. Every step grows roughly linearly with the log.

Peak memory holds the file text, the parsed backup, the device log, the merged copy and derived state. There is no fixed cutoff. Dropping the device-alone replay by counting notes from stored projections is the first saving to try if a phone cannot complete the 20,000-event acceptance example.

## Documents to update

- Keep Restore, Restore preview and Problem report in the [shared glossary](../../glossary.md) aligned with the behaviour.
- Keep `BackupFormatError` in [file formats](../../file-formats.md#json-backup) aligned with the codec.
- Keep the restore rows in [scheduling](../scheduling/implementation.md#when-calculations-happen) aligned with the number of replays.

## Deck recovery

Use the full event log, including decks without notes. Derive preview counts from the existing device and merged projections. Count only missing deletion events. Check for blank live names after replay of the backup and the union, including the transactional recheck. Locate a rejected name using the latest deck event. Replay numbers equal names. Test both event orders for concurrent note creation and deletion and round-trip both backup versions.

## Verification

Check the [acceptance examples](behaviour.md#acceptance-examples) alongside the tests below.

| Outcome | Checks |
| --- | --- |
| Additive recovery | Unit-test `planRestore` with deterministic logs: no overlap, full overlap, partial overlap, a device deletion, settings only and an empty device. Compare reducer output with replaying the expected log. Run the same cases through both storage adapters. Test settings history conflicts and choices, and missing, newer and already-present dictionary copies, including dictionary-only additions and repeat restores. |
| Format problems | Unit-test path mapping for each row of the format problems table, including the event index offset. |
| Deleted notes | Combine a deletion with another deletion, a review, and an edit on either side and in either order. Check the plan, the recheck inside the write in both adapters, and both locations in the report. |
| History problems and privacy | Build backups with a missing card, a conflicting ID and a reused card ID. Assert source, position, kind, short ID and reason, and that no note text or setting value appears. Test every `ReplayError` reason code from `reduceEvents` and the full-ID copy fallback. |
| Dialog and failures | Mount the dialog with fake file inputs and storage. Inject read and write failures, double activation and unmount during pending reads. Assert text, focus, call counts and that stored data is unchanged. Verify Settings entry and Library or Settings completion destinations. |
| Concurrency and atomicity | In the IndexedDB adapter with `fake-indexeddb`, change each restored data category between plan and write and assert a fresh preview or problem with nothing written. Abort after a partial transaction and assert no events, settings, history or dictionary copies persisted. |
| Accessibility and offline | Check keyboard use, focus, announcements and offline use on narrow and desktop layouts. |
| Large backup | Record checking and writing time and file size for 20,000 backup events into 1,000 device events on desktop and an iPhone in the pull request. |
