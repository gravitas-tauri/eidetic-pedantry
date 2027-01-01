# Repair local data

Status: planned. [Implementation](implementation.md).

## Purpose

A learner can inspect damaged local event records and propose repairs rather than [purging local data](../purge-local-data/behaviour.md). Repair may change or remove historical events and can change notes, cards and schedules. It is an exceptional recovery operation, not an ordinary edit or review.

Repair covers readable local event records only. It does not repair settings, backup files, browser-level storage corruption or remote data. It works offline without an account. [Restore backup](../restore-backup/behaviour.md) remains an additive operation and does not repair a file or replace local history.

## Inspect and repair local records

- I open **Repair local data** from Settings or a local-data startup error. The check reads a snapshot without changing it.
- If everything rebuilds, I see “No problems found in local events.” and can return to Study. This cannot guarantee historical accuracy.
- For an unreadable or unsupported record version I see why inspection stopped. I can cancel or consider the separate permanent purge warning.
- For a damaged event I see its position, type, time and ID where available. For example, event 1,042 of 1,284 shows an extra field and its proposed removal side by side.
- I can edit a proposed correction. For an unknown type I can choose a known type and supply required fields or explicitly remove the event. Nothing is saved yet.
- **Preview repair** validates and rebuilds the entire proposal. Unresolved errors identify the affected records, including dependencies. I can revise or cancel. Dependent events are never silently removed.
- I see each change and “1 event changed, 0 events removed. Repair can change notes, cards and review schedules.” Leaving before confirmation discards the proposal.
- The preview also warns that saving [stops **sync** on this device](#after-a-repair), even if it is not connected yet.
- **Save repair** preserves the exact original records in a recovery copy and replaces the log together. Navigation and repeat saves are blocked until completion.
- I see confirmation that the original records are preserved. Returning to Study uses the repaired log and discards stale state. Settings and saved files stay intact.
- If another window replaces the log, I am asked to reload before continuing. Unsaved work in that window cannot be saved against the replaced history.

## Recover an earlier local copy

- From Repair local data I can list retained recovery copies by creation time and record count, and inspect their records locally. Copies are retained separately for each replacement.
- I can select a copy and preview replacing the entire current event log with its exact records. The preview warns that events added since that copy will leave the active log, that the selected copy may be damaged, and that Study may not open afterwards. It gives the same **sync** warning as a repair.
- I explicitly confirm **Restore local copy**. The app preserves the entire current event log as another recovery copy and replaces it with the selected copy in one operation. The selected copy remains available. Settings and saved files stay intact.
- After success I return to inspection, not directly to Study. I can repair the restored records or return to Study if they rebuild. Cancel or leave before confirmation changes nothing.
- If the log or selected copy changes before confirmation, I inspect again. If saving fails, neither the replacement nor its new recovery copy is saved; retry requires confirmation again.

## After a repair

- This device stops exchanging data through [**sync**](../../glossary.md#sync). An ordinary merge could bring back a removed event or conflict with a corrected one. Saving a repair and restoring a local copy both have this effect.
- **Sync** reports that local data was repaired and that merging could undo the repair. It makes no contact with Google Drive and changes neither side.
- The block survives closing the app, disconnecting and connecting any account. Restoring an earlier local copy or a backup does not lift it.
- Capture, study, backup and restore work as usual. Other devices keep exchanging the history they have, without the repair.
- [Purging local data](../purge-local-data/behaviour.md) removes the block along with the repaired history. Connecting afterwards asks before adding the history in Drive, which still holds the original events.

## If saving stops

- A changed log or recovery copy requires a fresh inspection. Nothing is overwritten.
- A failed save, including insufficient space, leaves no partial copy or repair and does not block **sync**. Retry requires confirmation again.
- After closing during a save I check on reopening. Either the original remains or the complete repair and recovery copy were saved.

## Reference

The inspection reports record position and the reason; it shows available event ID, type and time without assuming malformed fields exist. The person can inspect original values locally. Diagnostics must not include stored content. The preview lists every removed or changed field and event, old and new values, and the number of changed and removed events; it must not claim the resulting history is historically accurate.

| Problem | Proposal |
| --- | --- |
| Extra field on a known, supported record | Propose removing that field; show its value before confirmation. Never strip fields from an unsupported version. |
| Missing field | Propose a default only where a documented, version-specific rule establishes its meaning. Otherwise ask the person for a valid value. Never invent IDs, timestamps, grades or historical facts. |
| Unknown event type in a supported version | Ask the person to choose a known type and its required values, or explicitly remove that event. Never infer a replacement or silently discard it. |
| Invalid field or inconsistent history | Highlight the problem; ask for an explicit correction when supported, otherwise leave it unresolved. Revalidate the entire proposal after every decision. |

The untouched records keep their contents and order. The recovery copy retains the original event records including malformed values, order and storage keys; it is not overwritten by later repairs. Repair cannot proceed if the original cannot be preserved. The recovery copy is separate from the event log, is not replayed or merged, and is included in local purge. Saved backup files are not changed. Recovery copies cannot be exported or imported; the ordinary backup format does not include them or promise to preserve malformed records. They can be lost when browser storage is cleared, so they are not an independent backup.

## Decisions

- Preview and explicit confirmation apply even to automatic proposals: removing a field or supplying a default can lose meaning.
- Replacing or removing events is a deliberate exception to append-only history. A successful validation proves structural and replay consistency, not truth. The original recovery copy reduces, but does not eliminate, the risk of loss.
- No default is approved by this draft. Each future automatic default requires a documented rule and tests before it is offered.
- Local copy restoration is a deliberate replacement, not additive backup restore. The displaced log is retained so the person can recover events removed from the active log. Raw file export and import are outside this design; use a separate valid backup where possible.
- A window with unsaved work must reload after a replacement rather than risking a write based on obsolete history. Older app versions cannot use the upgraded storage; if an older window blocks the upgrade, repair waits until it closes.
- A repair stays on this device. Combining histories by event ID cannot represent a removal or a correction, so **sync** stops until devices can agree which ones to honour. That agreement is deferred.
- A backup does not record that its events were repaired, which keeps its format unchanged. Another device that restores it treats them as ordinary history and is not blocked. Restore never removes events, and refuses a backup whose events differ from stored ones.

## Acceptance examples

- Extra field is previewed then removed only on confirmation; original records and untouched events are preserved.
- For a missing field, an approved version-specific default is proposed; an unapproved default is never invented.
- Unreadable records or newer versions are not altered or stripped.
- Valid, replayable data is unchanged.
- Unknown type requires an explicit replacement with valid values or explicit removal; original is visible.
- Missing required values and dependent events prevent saving; nothing is silently removed.
- Cancellation and leaving before confirmation write nothing.
- Repeated confirmation saves once.
- Another window changes events or the recovery copy after inspection; no stale proposal is saved.
- Two repairs retain separate copies; restoring the first retains the displaced log as a third copy and returns to inspection, even if the restored log is invalid.
- Cancel, stale preview, quota failure and interruption during local-copy restoration leave either the original active log or the complete replacement and displaced-log copy.
- A window with a draft made before replacement cannot save it afterwards; a blocked older window prevents repair until closed.
- Inject failures during recovery-copy creation and log replacement; neither is partially committed.
- Interruption leaves either the original or the repaired log plus its complete recovery copy.
- A repair removes an event still present in Drive. **Sync** stops before any contact, and still does after a reload, disconnecting and connecting again.
- A repair completes while an exchange waits for a response. The exchange adds nothing to the repaired log.
- A failed repair leaves **sync** working as before.
- A device that was never repaired is not blocked, including one upgraded from an earlier app version.
- Keyboard operation, focus and announcements work offline on phone and desktop.
