# Back up data: implementation notes

Status: planned. Design for [UC-31](behaviour.md).

## Boundaries

Follow the [project structure](../../PROJECT_STRUCTURE.md).

| Layer | Responsibility | Unchanged |
| --- | --- | --- |
| `src/core/ports` | Define a `FileSink` port for preparing a delivery and invoking it. Keep browser types and the delivery choice inside the adapter. | Event models, reducer, scheduler, Clock and Storage contracts |
| `src/infra` | Implement the port in `platform`. Reuse the version 1 JSON codec in `importExport`. | IndexedDB schema, migrations and note file codecs |
| `src/modules/backup` | Own the Vue page, preparation, comparison, delivery state and route through the module's public API. | Note importing, capture and review |
| `src/app` | Register `#/backup`, link from Home and inject storage, clock, scheduler and delivery adapter. | Offline caching strategy and existing routes |

## Preparation

1. **J1.2, E1–E3, E9.** On page entry or retry capture the local calendar date from the clock. Await `readEvents()` followed by `readSettings()`. Check log length and own settings keys for emptiness. Separate reads avoid a new storage method but provide no cross-read transaction.
2. **J1.2.** Count current notes with `reduceEvents(log, scheduler)`. Use the same log for the event count and encoding. Release derived state before encoding.
3. **J1.3, E3–E4.** Use `writeJsonBackup(events, settings)` and encode the result as UTF-8. Decode the exact delivery bytes and call `readJsonBackup`. Compare the parsed events and settings by JSON value, preserving array order and comparing object keys independently of insertion order. A count comparison misses substitutions. Separate encoding exceptions from read-back errors. Drop source and parsed objects after comparison.
4. **J1.4.** Pass only checked bytes, the suggested name and `application/json` to the adapter. Retain the prepared delivery in page memory. Enable the single **Save backup** control.

The [codec](../../file-formats.md#json-backup) validates structure. Replay of a valid fixture belongs in verification. No restore transaction, merge or storage write runs in preparation.

## Delivery and lifecycle

- **J1.5–J1.8.** Build a single `File` synchronously in the save handler. Select sharing for standalone display mode with a positive `navigator.canShare({ files })` result and available `navigator.share`. Invoke sharing directly in the button handler before any await to preserve user activation. In all other cases, including a missing capability probe, click a temporary anchor with an object URL and the suggested name. Remove the anchor and defer URL revocation until the browser has started processing the click. Clean up on exceptions too.
- **E5–E6.** Map a share rejection named `AbortError` to cancellation. Keep the prepared delivery for retry on cancellation or rejection. Clear it on successful handoff. Route unexpected E3, E4 and E6 failures through `reportError` from `src/shared/reportError.ts` with diagnostics that exclude personal data and file contents.
- **E7–E8.** Invalidate pending operations on unmount, ignore stale completions and release page references. Guard preparation and delivery against re-entry. Reset busy state on each live completion. Use native buttons, a persistent live region and focus management for replacement actions.

## Cost and limits

Counting notes replays the log once. Preparation takes linear time and memory in the encoded data size, with the log, JSON text, bytes and parsed copy potentially live together. [Scheduling measurements](../scheduling.md) give 12.6 MB for 20,001 events and 38.7 MB for 60,001. These are size estimates for planning, not peak memory measurements. There is no fixed event cutoff. Investigate streaming if memory pressure prevents completion, preserving full verification before delivery.

## Documents to update

- Keep [Backup in the glossary](../../glossary.md) and the [JSON format](../../file-formats.md#json-backup) aligned with the data contract. Link the format guide to the backup journey at implementation.
- Mark both topic documents current once implementation and verification agree with the scenarios.

## Verification

Numbers refer to the [acceptance scenarios](behaviour.md#acceptance-scenarios).

| Scenarios | Checks |
| --- | --- |
| 1, 4, 14 | Round-trip a deterministic log through delivery bytes and the real reader. Compare every event, nested settings and reducer output using the same scheduler. Cover deletion, undo, distinct card schedules, Unicode, empty settings and settings alone. Check local dates around midnight and absence of a byte order mark. |
| 2, 7, 8, 15 | Cross browser tab and standalone mode with supported, unsupported and missing file sharing APIs. Fake cancellation, rejection and anchor failures. Check identical retry bytes and URL cleanup. Verify saving on an installed iPhone and downloading in a desktop browser manually. |
| 3–6 | Mount the page with empty and deleted-note fixtures. Inject failed reads, invalid records, decoding errors and equal-length substitutions. Assert the specified text, retry state and zero delivery calls on failure. |
| 9–11 | Control pending reads with promises. Navigate away, double-activate actions and append events between reads. Assert call counts, captured values and absence of stale UI updates. |
| 12 | Spy on every storage write across all tests. Check keyboard navigation, focus, live announcements and offline use on narrow and desktop layouts. |
| 13 | Record elapsed preparation time, file size and peak memory where measurable for 20,000 events on phone and desktop in the pull request. Verify the resulting bytes. |
