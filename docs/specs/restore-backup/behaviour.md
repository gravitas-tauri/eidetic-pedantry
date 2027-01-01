# Restore a backup

Status: current. [Implementation](implementation.md).

## Purpose

I can recover my progress from a [backup](../backup-data/behaviour.md) while keeping work saved on this device. To bring in a spreadsheet I use [Import notes](../note-importing/behaviour.md).

## Restore my history

- In Settings I open **Restore backup**. The dialog explains that histories merge and I can resolve conflicting settings.
- I choose a file. Dismissing the picker leaves the dialog unchanged. During “Checking backup…” nothing is written.
- I see the filename, events to add and already present, note counts before and after, settings and [saved dictionary entries](../linking-notes-to-lexemes/behaviour.md#dictionary-updates) to recover. I can choose another file.
- For example, my three notes plus 128 distinct notes give 131. I choose **Restore 1,284 events**. Repeated taps and navigation are blocked during “Restoring…”.
- The app rechecks the combined history, appends missing events in file order and saves settings and missing or strictly newer dictionary copies together. My backup stays unchanged.
- Focus moves to the result with counts added and total notes. I can open Library or close the dialog to return to Settings.

## Check problems before restoring

- An unreadable file can be selected again. Invalid UTF-8, JSON or format shows the reason. A history that fails to rebuild on its own identifies the offending event.
- If the same event ID has different contents I see both positions. If each history works separately but the combination fails, the report identifies the conflict. Neither case writes anything.
- If I deleted a note on this device and the backup changes it, or the other way round, the report names both events. Restoring has no way to choose between them, so it writes nothing.
- Settings history records with the same ID and different contents block restoration without revealing values. For independent conflicting choices I see each complete value and latest reported time or “Time unknown”. I choose one per conflict or cancel by choosing another file.
- Confirmation covers all branches. Keep a strictly later chosen entry. For earlier or tied choices append the decision at the later of the current time and one millisecond after the latest competitor.
- If nothing needs adding, including dictionary copies, I can choose another file. Closing before confirmation discards the preview and pending results.
- If another window changes the result, the app repeats checks against the loaded file and asks me to confirm fresh counts or shows the resulting problem.
- A failed write keeps the preview for retry. Closing during a write leaves all or none of the additions. Reopening the file shows what remains.

## Reference

Each version rejects schedulingState on a card and stateBefore or stateAfter on a review. The format error identifies the event and field.

### Combining rules

Two devices can record distinct changes at the same time. Both survive, even with identical values. A later clock reading alone cannot show whether one person saw the other change. Version 1 preserves the recorded timestamps and supplies no general history of which edits incorporate others. Restore checks that the combined events can be replayed before saving.

| Rule | Detail |
| --- | --- |
| Events | An event is identified by its ID. A backup event whose ID and contents match an event on the device is already there and is skipped. A backup event whose ID is not on the device is added. An ID with different contents is a conflict. |
| Event order | Added events keep their order in the backup file and follow the events already on the device. Rebuilding orders all events by time, then ID, so the order of addition does not change the result. |
| Settings | Merge each preference and the complete study session pair independently. Preserve unrecognised keys, adding missing ones. |
| Suspended and buried cards | Combine recorded changes as [sync does](../syncing-data/behaviour.md#r2--what-travels), without asking. If the backup holds only a state without history, it applies only to a card that has no state on this device. |
| Settings history | Preview and restore missing records separately. Matching IDs with different contents stop restore. |
| Nothing removed | Existing events and settings history remain intact. A confirmed choice can change the active value. A note deleted on the device stays deleted, even when the backup still has it, [unless a later decision kept it](../event-log/behaviour.md#r1--keep-earlier-actions). |
| Decks | Combine independent changes as the [deck rules](../managing-decks/behaviour.md#changes-from-another-device) say, without asking. The result matches what [sync](../syncing-data/behaviour.md) would produce. |
| Deleted notes | If both sides deleted a note, or one deleted it and the other only reviewed it, added cards or changed its link, it stays deleted and every event is kept. If one side deleted it and the other changed its contents without knowing, the restore is refused whichever came first. |
| All or nothing | A restore adds every missing event and setting, or nothing. A partial restore is never offered. |
| Repeat | Restoring the same file again finds nothing new. |

### Restore preview

| Line | Contents |
| --- | --- |
| File | The file name and the number of events in the backup. |
| Events | The number of events to add and the number already on this device. |
| Notes | Current notes on this device now and after restoring. |
| Decks | Show live counts before and after restore and the number of new deletion events. Include empty decks. Preserve identity, language pairs and note ownership. Separating two Default decks adds events of its own, which the number to add includes. A deleted deck stays deleted after restoring an older file. A replacement can reuse its name with a fresh ID. |
| Dictionary entries | Count missing and strictly newer copies to restore, even when all events are present. |
| Settings | Show additions and any choices needed before confirmation. |
| Action | **Restore N events**, **Restore N settings** when only settings and their history are new, or **Restore N settings history records** for history alone. |

### Format problems

The format error names the first problem found and where it is, counting events from 1 in file order.

| Problem | Text shown |
| --- | --- |
| Not valid UTF-8 or JSON | "The file is not valid JSON." |
| `version` is a number other than 1 or 2 | "Backup version N is not supported. It may come from a newer version of the app." |
| Repeated field name | "The backup repeats a field name." |
| Missing or invalid top-level field | "The backup is missing its events or settings, or has fields this app does not know." |
| Invalid event | "Event N of T has an invalid FIELD." |
| Invalid setting | "The setting KEY has an invalid value." |

### Problem reports

A **card** ID remains in use after its **note** is deleted. Preview identifies the second **card** creation in replay order and says the ID was already used in the **backup** or the combined history. Identical copies of one **event** count once.

For a note deleted on one side and changed on the other, the report gives the position, kind, time and short ID of both events and says that the app cannot choose between them.

History errors show which event caused the problem and where it is, so the person can tell whether the fault lies in the backup, on this device, or only in the combination.

| Part | Content |
| --- | --- |
| Where | "In the backup", "On this device", or both for conflicting IDs. |
| Position | "event N of T", counting from 1 in backup file order or in the order events were added to this device. |
| Event | The kind of event in words (note added, note edited, note deleted, card added, review, review undone, deck changed, deck deleted, deck separated), its date and time in the person's time zone, and the first 4 characters of its ID followed by "…". |
| Reason | One of the reasons below. |

| Reason shown |
| --- |
| "adds a note that already exists" |
| "edits a note that does not exist" |
| "deletes a note that does not exist" |
| "adds a card that already exists or whose note does not exist" |
| "reviews a card that does not exist" |
| "has a review time that differs from the event time" |
| "is a review the scheduler cannot apply" |
| "undoes a review that does not exist" |
| "changes a deck language from L1 to L2" |
| "has invalid deck languages or note ownership" |
| "deletes a deck that does not exist" |
| "uses a blank deck name" |
| "has the same ID as another event with different contents" (two events within the backup) |
| "has an invalid ID, time or kind" |

The report never shows note text, tags or setting values. **Copy details** copies the report, including full event IDs, so the person can keep it or share it when asking for help. When the device does not allow copying, the app shows "Could not copy. Select the full details below and copy them." and a read-only **Problem details** box holding the same text with full event IDs, focused and selected.

### Access and limits

| Rule | Detail |
| --- | --- |
| File choice | The picker accepts any file and suggests `.json`. The extension has no other effect. |
| Offline | Restoring works offline without an account. The file is read on the device and never uploaded. |
| Access | Controls are native buttons with accessible labels and keyboard support. Progress, the preview, results and problems are announced. Focus moves to the result or the problem. |
| Size | There is no fixed limit. A 20,000-event backup must restore on desktop and phone. |

## Decisions

- **Add only.** Restoring merges because the event log is append-only. Replacing the device's data would destroy events recorded since the backup, and sync will need the same additive merge. Replacing is deferred until someone needs it, as an explicit and separately confirmed action.
- Each installation records defaults. Keep all roots. Edits take precedence over defaults and descendants over ancestors. For defaults alone or matching values use the latest ordering time then greatest ID. Object property order is immaterial. Plain legacy choices on the device and in files share a stable identity by setting and value. Their reported time is unknown. The restored theme applies immediately after confirmation succeeds.
- Every edit follows its parents by at least one millisecond, even with a future clock. Keep the actual clock reading separately.
- **Preview before writing.** The preview lets the person see how much will be added before anything is written, and lets them choose another file after picking the wrong one. It costs one extra tap.
- **Refuse rather than repair.** Skipping a conflicting or inconsistent event could drop reviews or leave cards without notes, which is silent data loss. The app refuses the whole restore and says where the problem is. Repair tools are deferred.
- **Check the backup alone first.** Rebuilding the backup on its own before combining it costs one more pass, but it separates a damaged file from a clash with this device. The device's own log is already checked whenever an event is added to it.
- **Check again when writing.** Another window can add events between the preview and the write. Re-checking inside the write keeps the restore atomic. Showing a new preview, rather than writing the new numbers silently, keeps the counts the person confirmed truthful.
- **Report a backup that cannot be rebuilt as an app fault.** A backup made by this app comes from a log that was checked as each event was added, so a failed rebuild means an app bug or a damaged file. The report holds event kinds and positions only, without content. Format and merge errors describe the file or this device's data and are not reported.
- **No choice between note versions.** Choosing between a deletion and an edit needs a form that only [sync](../syncing-data/behaviour.md) has. Keeping either one silently could lose work. A single history that already holds both is accepted with the note deleted, because its device already shows it that way.
- **Restoring alongside a study session.** Restoring is allowed while another window has a study session open. That window's next read or write sees the restored events. A review it appends between the preview and the write requires a fresh preview, so the counts the person confirmed stay true.
- **Separate dialog from Back up data.** That dialog prepares a backup file as soon as it opens, which a person who only wants to restore does not need.

## Acceptance examples

- Conflicting history records prevent every write and disclose no setting values.
- Choosing an earlier session pair survives another restore of either branch.
- 9 device events and a 1,284-event backup with no overlap produce 1,293 events, 131 notes, and the backup's card schedules and review history including undo. The device's 3 notes are unchanged. Two settings are added and the device's value of the shared key is kept.
- Restoring a backup on an empty device reproduces exactly the notes, cards, decks, schedules, reviews and settings rebuilt from the backup.
- A backup sharing 1,000 identical events with the device adds only the other 284. The preview says "284 to add · 1,000 already on this device".
- A note deleted on the device after the backup stays deleted after restoring.
- A backup that reviews a card of a note deleted on this device restores. The note stays deleted and the review is kept. So does a backup that deleted the same note.
- A backup that changes the meaning of a note deleted on this device restores nothing. The report names the deletion on this device and the edit in the backup. The same happens with the sides swapped.
- I suspend a card, back up, then make it active. Restoring that backup leaves it active. If I instead suspend it on another device and restore that later backup here, it is suspended.
- Every event already present and one missing setting key gives **Restore 1 setting**, which adds that key and no events.
- Dismissing the picker shows no message and reads nothing.
- A failed file read shows the read message and writes nothing.
- Invalid JSON, version 3, an unknown top-level field, an invalid timestamp in event 13 and an invalid setting each show the matching text from the format problems table. Nothing is written.
- A backup whose event 1,042 reviews a missing card names that event, its position, kind, date and short ID, says "In the backup", and writes nothing.
- One event ID with different contents names both positions and writes nothing, including none of the other new events.
- Round-trip an empty deck and a renamed deck with notes, cards and reviews. A version 1 file preserves Default’s non-English base language.
- Delete an empty deck and reuse its name. Repeated restores and a pre-deletion backup leave only the replacement visible and both identities in history.
- Restore a backup in which a Default deck from an earlier version was renamed or deleted while empty. The result matches the backup.
- Reject a blank deck name. Explain the problem and write nothing.
- A backup that deletes a deck where this device added a note leaves the deck and its note in place. A backup with another deck called Travel leaves both, the later one as Travel 2.
- A German Default deck in the backup and a later French one on the device give Default and French, each with its own notes, cards and reviews. Restoring the same file again finds nothing new.
- Restoring the same file twice writes nothing the second time and shows the already restored message.
- A failed write leaves stored events and settings unchanged, keeps the preview, and lets the person try again.
- An event added in another window after the preview causes a new preview with new counts and no write. A conflicting event added there blocks the merge. Another window restoring the same file first leaves nothing to restore.
- Two rapid selections of **Restore** produce one write.
- Leaving during the check or at the preview writes nothing and shows no late announcement.
- A write interrupted by closing the page leaves either all of the new events and settings or none.
- Problem reports contain no note text, tags or setting values. **Copy details** copies full event IDs. A refused copy shows the same full details, focused and selected.
- Works offline and by keyboard on narrow and desktop layouts. Progress, the preview, results and problems are announced.
- A 20,000-event backup restores into a 1,000-event device on desktop and phone.
