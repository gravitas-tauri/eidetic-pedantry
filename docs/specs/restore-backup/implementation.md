# Restore a backup: implementation notes

Status: current. Design for [UC-32](behaviour.md).

## Boundaries

Follow the [layer boundaries](../../development/layer-boundaries.md).

| Layer | Responsibility | Unchanged |
| --- | --- | --- |
| `src/core/events` | Throw a typed `ReplayError` from `reduceEvents` and `mergeEvents`, carrying a reason code, the event ID and any detail the reason needs, such as both deck languages. Keep the existing messages. Wrap a scheduler exception during a review as a `reviewRejected` `ReplayError`, with the original as `cause`, so a rejected review is located like any other fault rather than shown as a failure to retry. | Event models, ordering, the conflict rule, scheduler use |
| `src/core/restore` | A pure `planRestore(device, backup, scheduler)` that returns the events and settings to add with the preview counts, or a located problem. Used by the page. `verifyRestore(device, backup, expected, scheduler)` repeats the cheap comparisons and replays only the merged log, for storage adapters inside the write. Also `StaleRestoreError` for E9 and `BackupFormatError` for E3. | Reducer and merge semantics |
| `src/core/storage` | Add `restoreBackup(backup, expected)` to the `Storage` port. | Existing methods and their atomicity |
| `src/infra/storage` | Implement `restoreBackup` in the IndexedDB and memory adapters. | IndexedDB schema, stores and migrations |
| `src/infra/importExport` | Make `readJsonBackup` throw `BackupFormatError` with the path of the first invalid value, the event count when `events` is an array, and the version number when only the version is unsupported. Invalid JSON stays a `SyntaxError`. | Version 1 format and its validation rules |
| `src/modules/restore` | The Vue page, file reading, state, text for problems and results, and **Copy details**. | Backup, note importing, capture and review |
| `src/app` | Register `#/data/restore`, link **Restore backup** from Data, and inject storage, scheduler and the JSON reader. | Existing routes and offline caching |

## Common log conventions (J1.4, E5–E7)

[Log operations](../../../src/core/log/index.ts) implement [#123](https://github.com/gravitas-tauri/eidetic-pedantry/issues/123) in core. Union operates on one log at a time, independently of storage and input order. Compare JSON objects independently of property order and arrays in order. Event replay uses the same normalisation as merge. Merge returns detached data. Replay still validates domain references. Version 1 has no general parent metadata and plain settings have unknown ancestry.

For histories with explicit ancestry, group changes by object or setting. A known root has an empty parent list. Unknown ancestry stays unknown. Only explicit parent references remove heads. A decision cites every head it reconciles. A prerequisite orders an entry without superseding anything. Missing, repeated, cross-history parent or non-earlier references invalidate the combined history. Strictly earlier dependencies also exclude cycles.

Use the later of reported time and one millisecond after the latest direct dependency for a new dependent entry. Keep reported time separately. Reject overflow. The caller supplies only relevant dependencies. Version 2 retains the existing conservative ordering constraints on writes and stores direct parents as described in [FD-28](https://github.com/gravitas-tauri/eidetic-pedantry/issues/124).

| History | Scope and responsibility |
| --- | --- |
| Notes and decks | Track edits and deletion per note or deck. A deck required by a note is a prerequisite. Features decide incompatible edits. |
| Lexeme links | Link, unlink and decline concern the same note's link choice, independently of its text. |
| Cards and reviews | Card creation requires its note. During **restore** replay (E4, E6, E9), track all created **card** IDs after **event** deduplication, including deleted ones. This costs O(c) space for c distinct IDs. Startup keeps ordinary replay so existing histories remain accessible. A review requires its card. Preserve independent reviews and rebuild scheduling by replay, applying each card's reviews in order of [actual review time](../scheduling/implementation.md#review-times). |
| Undo | Reference the review being undone and retain the original review. |
| Settings | Keep a separate log with one history per setting, including a complete session pair. [#91](https://github.com/gravitas-tauri/eidetic-pedantry/issues/91) owns decisions. |

Union sorts unique entries in O(n log n) time with O(n) space, plus duplicate content comparisons. Checking ordered dependencies takes linear time in entries and references. [Log tests](../../../tests/log.test.ts) cover union laws, branches and clocks. [Event tests](../../../tests/events.test.ts) cover version 1 compatibility. Keep the [glossary](../../glossary.md) aligned.

For E5b, replay tagged setting entries and decisions by parent ID. Decisions reference the selected entry and retain its reported time. Compare the device history and choices again before writing. Sorting costs O(n log n) for n records. Test ties, future clocks, legacy imports and repeated merges. Settings history uses a separate union by record ID. Include missing records in preview and confirmation. Recheck that union under the same transaction as events and plain settings. A conflicting record stops the whole restore (E5a). The [file formats](../file-formats/implementation.md) define both versions.

## Checking and preview

1. **J1.3, E1.** Use a native file input with `accept=".json,application/json"`. A `change` event with no file returns to the idle state.
2. **J1.4, E2–E3.** Read with `File.arrayBuffer()`. A rejection is E2. Decode with `new TextDecoder('utf-8', { fatal: true })`. A decoding failure, a `SyntaxError` and every `BackupFormatError` are E3. Map the error's path to the [format problems](behaviour.md#format-problems) table: an unsupported version number gives the version text, a repeated key gives its text, `$.events[i]…` gives event `i + 1` and the field names, `$.settings.KEY` gives the key, and anything else gives the top-level text.
3. **J1.4, E4–E7.** Await `readEvents()` and one snapshot of settings and history, then call `planRestore`:
   1. Replay the backup's events alone. A `ReplayError` is E4, located in the backup.
   2. Replay the device's events to count current notes. A failure here is unexpected, because every stored append was validated. Report it and show E8's text.
   3. Call `mergeEvents(device, backup)`. A conflict is E5, located in both logs by ID.
   4. Replay the merged log. A `ReplayError` is E6, located by looking up the event ID in the backup first, then on the device.
   5. Select backup events whose IDs are not on the device, in backup file order, and the backup's own setting keys that the device lacks. No additions across all three sets is E7.
4. **J1.5.** Keep the parsed backup and the plan in page memory. Drop the file bytes, text, merged log and derived state once the plan is built.

Positions come from index maps of event ID to position in each source, built once per plan. Dates use `Intl.DateTimeFormat` with the person's locale and time zone.

## Writing

- **J1.7, E9.** `restoreBackup(backup, expected)` opens one `readwrite` transaction over the events and settings stores. It reads both and calls `verifyRestore`, which aborts the write with `StaleRestoreError` when the stored event count, the IDs to add or the setting keys to add differ from `expected`, or the merged log no longer replays. It does not replay the backup or the stored log on their own. `planRestore` already checked the same parsed backup, and every stored append was validated. Replaying only the merged log is what keeps the stored log valid. The log is append-only, so the count catches any event added in another window, even one that leaves the IDs to add unchanged but would make the confirmed note count wrong. Otherwise it adds each selected event and writes the settings with the added keys, building them with `Object.fromEntries` so a `__proto__` key stays an ordinary setting. Any exception aborts the whole transaction. This keeps E12 all-or-nothing, because IndexedDB commits a transaction completely or not at all.
- **E9.** On `StaleRestoreError` the page runs step 3 of checking again with the parsed backup and fresh reads, then shows the new preview, E5, E6 or E7.
- **E8.** Any other rejection keeps the plan and re-enables the buttons. Report it through `reportError` from `src/shared/reportError.ts`.
- **E10–E11.** Guard checking and writing against re-entry. Invalidate pending work on unmount, and ignore stale completions. Block in-app navigation with a route guard only while the write runs.
- **J1.8.** Count notes from the plan's merged replay rather than reading again. Announce the result in a persistent live region and move focus to it.

`appendEvents` is not reused. The events store has no unique index on event ID and replay deduplicates identical events, so it would store a second copy of an event already present, and it does not touch settings.

## Reporting

- E2, E3, E5, E5a, E6 and E7 are expected conditions and are not reported.
- E4, E8 and an unexpected device replay failure are reported.
- Diagnostics contain the path, reason code, event kind and positions only: no note text, tags, setting keys or values, or event IDs.
- **Copy details** writes the problem report text, with full event IDs, using `navigator.clipboard.writeText`. A rejection, or a missing clipboard API, shows the message and a read-only `textarea` holding the same text with full IDs. The page focuses it and selects its contents, so copying by hand gives what **Copy details** would have copied.

## Cost and limits

A restore replays the log four times. Checking replays the backup alone, the device alone and the merged log. Writing merges again and replays the merged log once. Each merge copies and sorts the combined log, and the write first copies the backup. Every step grows roughly linearly with the log.

Peak memory holds the file text, the parsed backup, the device log, the merged copy and derived state There is no fixed cutoff. Dropping the device-alone replay by counting notes from stored projections is the first saving to try if a phone cannot complete scenario 20.

## Documents to update

- Keep Restore, Restore preview and Problem report in the [shared glossary](../../glossary.md) aligned with the behaviour.
- Keep `BackupFormatError` in [file formats](../file-formats/implementation.md#json-backup) aligned with the codec.
- Keep the restore rows in [scheduling](../scheduling/implementation.md#when-calculations-happen) aligned with the number of replays.

## Deck recovery (D1–D3)

Use the full event log, including decks without notes. Derive preview counts from the existing device and merged projections. Count only missing deletion events. Check final live names after replay of the backup and the union, including the transactional recheck. Intermediate name collisions can disappear through deletion or renaming. Index the final names and locate a conflicting change in linear time. Apply the deck management rules for blank names, the reserved Default name and case-insensitive comparisons. Locate a rejected name using the visible deck event. Test both event orders for concurrent note creation and deletion and round-trip both backup versions.

## Verification

Numbers refer to the [acceptance scenarios](behaviour.md#acceptance-scenarios).

| Scenarios | Checks |
| --- | --- |
| 1–5 | Unit-test `planRestore` with deterministic logs: no overlap, full overlap, partial overlap, a device deletion, settings only and an empty device. Compare reducer output with replaying the expected log. Run the same cases through both storage adapters. |
| 8 | Unit-test path mapping for each row of the format problems table, including the event index offset. |
| 9–11, 18 | Build backups with a missing card, a conflicting ID and a different deck language. Assert source, position, kind, short ID and reason, and that no note text or setting value appears. Test every `ReplayError` reason code from `reduceEvents`. |
| 6, 7, 12, 13, 15, 16 | Mount the page with fake file inputs and storage. Inject read and write failures, double activation and unmount during pending reads. Assert text, focus, call counts and that stored data is unchanged. |
| 14, 17 | In the IndexedDB adapter with `fake-indexeddb`, append an event between plan and write and assert `StaleRestoreError` with nothing written. Abort a transaction after the first `add` and assert nothing persisted. |
| 19 | Check keyboard use, focus, announcements and offline use on narrow and desktop layouts. |
| 20 | Record checking and writing time and file size for 20,000 backup events into 1,000 device events on desktop and an iPhone in the pull request. |
