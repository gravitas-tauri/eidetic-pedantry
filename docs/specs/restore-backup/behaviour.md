# Restore a backup: functional specification

Status: current. [#124](https://github.com/gravitas-tauri/eidetic-pedantry/issues/124). Issues: [#108](https://github.com/gravitas-tauri/eidetic-pedantry/issues/108), [#91](https://github.com/gravitas-tauri/eidetic-pedantry/issues/91), [#123](https://github.com/gravitas-tauri/eidetic-pedantry/issues/123), [#57 (UC-32)](https://github.com/gravitas-tauri/eidetic-pedantry/issues/57). Design: [implementation](implementation.md).

## Purpose

A person who has lost local data, or who moves to a new browser, wants their notes, cards, scheduling and review history back from a [backup](../../glossary.md) they saved with [Back up data](../backup-data/behaviour.md). Restoring adds whatever the backup has and the device lacks. The preview counts saved lexemes to restore, even when the events already exist. The same commit fills missing copies and replaces strictly older versions. Links work offline as described in [J7](../linking-notes-to-lexemes/behaviour.md#journey-j7-restore-links-on-a-new-phone). It preserves both histories and resolves conflicting settings once.

Out of scope: replacing the device's data with the backup, choosing which events to restore, repairing a damaged backup, restoring from note files (see [importing notes](../note-importing/behaviour.md)), and sync. Sync will combine event logs the same way, without a file.

## Where it fits

From Data the person opens **Restore backup**, chooses the file from the device, checks the restore preview, restores, and goes to the Library or back to Data.

```mermaid
flowchart TD
  J1s1["J1.1 Data"] --> J1s2["J1.2 Restore backup page"]
  J1s2 --> J1s3["J1.3 Choose file"]
  J1s3 -->|Picker dismissed| E1["E1 No file chosen"] --> J1s2
  J1s3 --> J1s4["J1.4 Read and check"]
  J1s4 -->|Read fails| E2["E2 Cannot read file"] --> J1s2
  J1s4 -->|Not a backup| E3["E3 Not a backup"] --> J1s2
  J1s4 -->|Backup inconsistent| E4["E4 Backup cannot be rebuilt"] --> J1s2
  J1s4 -->|Same ID, different contents| E5["E5 Conflicts with this device"] --> J1s2
  J1s4 -->|Conflicting settings history| E5a["E5a No changes"] --> J1s2
  J1s5 -->|Different choices| E5b["E5b Choose settings"] --> J1s6
  J1s4 -->|Combination inconsistent| E6["E6 Cannot combine"] --> J1s2
  J1s4 -->|Nothing new| E7["E7 Already restored"] --> J1s2
  J1s4 --> J1s5["J1.5 Restore preview"]
  J1s5 -->|Choose another file| J1s3
  J1s5 --> J1s6["J1.6 Restore"] --> J1s7["J1.7 Write"]
  J1s6 -->|Repeat selection| E10["E10 Ignore repeat"] --> J1s7
  J1s7 -->|Write fails| E8["E8 Cannot save"] --> J1s5
  J1s7 -->|Data changed since preview| E9["E9 Check again"] --> J1s5
  J1s7 --> J1s8["J1.8 Restored"] --> J1s9(["J1.9 Library or Data"])
  J1s4 & J1s5 -->|Leave| E11["E11 Leave before restoring"]
  J1s7 -->|Close page| E12["E12 Close during write"]
```

## Journey J1: Restore a backup

**Who and when.** A learner's browser cleared its storage two weeks ago. Since then they have added 3 notes on this device, which is 9 events, with 1 saved setting. They saved `eidetic-pedantry-backup-2026-12-01.json` before the loss. It holds 128 notes, 1,284 events and 3 settings.

**Start.** Data.

1. **Person** selects **Restore backup**.
2. **App** shows the Restore backup page with **Choose backup file** and "Restoring adds what is in the backup to this device. It preserves your history and asks you to resolve conflicting settings."
3. **Person** selects **Choose backup file** and picks `eidetic-pedantry-backup-2026-12-01.json`.
4. **App** shows "Checking backup…". It reads the file as a [version 1 or 2 JSON backup](../file-formats/implementation.md#json-backup), rebuilds notes and cards from the backup alone, reads this device's event log and settings, combines the two logs by event ID and rebuilds notes and cards from the result. Nothing is written.
5. **App** shows the [restore preview](#restore-preview): "eidetic-pedantry-backup-2026-12-01.json · 1,284 events · 1,284 to add · 0 already on this device", "Notes on this device: 3 now, 131 after restoring" and "Settings: 2 to add · 1 kept as set on this device". It offers **Restore 1,284 events** and **Choose another file**.
6. **Person** selects **Restore 1,284 events**.
7. **App** disables both buttons, shows "Restoring…" and blocks navigation within the app. In one atomic write it re-checks the combination against the data stored at that moment, appends the 1,284 events missing from the device in backup file order, and adds the 2 settings the device lacks.
8. **App** moves focus to "Backup restored · 1,284 events added · 2 settings added · 131 notes on this device" and offers **Library**. The back button returns to Data.
9. **Person** selects **Library**.

**End.** The Library lists 131 notes. The app rebuilds schedules from card addition times and active reviews, and the 3 notes added since the loss are unchanged. The backup file is unchanged.

**Paths that leave this journey:** E1 (J1.3), E2–E7 (J1.4), E8 and E9 (J1.7), E10 (J1.6), E11 (J1.4–J1.5), E12 (J1.7).

## Exception paths

Every path except J1 leaves stored data unchanged.

### E1: No file chosen

- **Branches from:** J1.3. **When:** the person dismisses the file picker.
- **Path:**
  1. **App** keeps the page as it was, without a message.
- **Ends:** J1.2.

### E2: Cannot read the file

- **Branches from:** J1.4. **When:** the browser cannot read the chosen file, for example because it was moved or deleted after it was chosen.
- **Path:**
  1. **App** shows "Could not read this file. Choose it again or choose another file."
- **Ends:** J1.2.

### E3: Not a backup

- **Branches from:** J1.4. **When:** the file is not UTF-8 JSON, or it does not match a supported backup format.
- **Path:**
  1. **App** shows "This file is not a backup this app can restore." followed by the [format problem](#format-problems), such as "Event 13 of 1,284 has an invalid timestamp."
- **Ends:** J1.2.

### E4: Backup cannot be rebuilt

- **Branches from:** J1.4. **When:** the file matches the format, but notes and cards cannot be rebuilt from the backup's events alone.
- **Path:**
  1. **App** shows "This backup cannot be restored because its history is inconsistent." followed by the [problem report](#problem-reports), such as "In the backup, event 1,042 of 1,284 (review, 3 March 2026 10:14, ID 6f1c…): reviews a card that does not exist."
- **Ends:** J1.2. The fault is in the file, so choosing it again gives the same result.

### E5: Conflicts with this device

- **Branches from:** J1.4. **When:** an event in the backup has the same ID as an event on this device but different contents.
- **Path:**
  1. **App** shows "This backup conflicts with data on this device." followed by the [problem report](#problem-reports) for both copies, such as "Event ID 6f1c… is event 412 of 1,284 in the backup (note edited, 2 May 2026 08:30) and event 7 of 9 on this device (note edited, 2 May 2026 08:30). Their contents differ."
- **Ends:** J1.2.

### E5b: Choose between independent settings

- **Branches from:** J1.5. **When:** surviving edits disagree.
- **Path:**
  1. **App** shows each distinct complete value and the reported time of its latest entry, or “Time unknown”.
  2. **Person** selects one per conflict or chooses another file to cancel.
- **Ends:** J1.6. Confirmation records a decision covering all branches. Keep a strictly later chosen entry. For earlier or tied choices append the value at the later of the current time and one millisecond past the latest competing entry.

### E5a: Conflicting settings history

- **Branches from:** J1.4. **When:** settings history records share an ID but have different contents.
- **Path:**
  1. **App** shows "This backup contains conflicting settings history." and "The settings history contains incompatible records. Nothing was restored."
- **Ends:** J1.2 with local data unchanged.

### E6: Cannot combine

- **Branches from:** J1.4. **When:** the backup and this device's log each rebuild correctly on their own, but their combination does not.
- **Path:**
  1. **App** shows "This backup cannot be combined with the data on this device." followed by the [problem report](#problem-reports), such as "In the backup, event 1 of 1,284 (deck changed, 4 January 2026 09:00, ID 0b7e…): changes a deck language from French to German."
- **Ends:** J1.2.

### E7: Already restored

- **Branches from:** J1.4. **When:** every event and settings history record in the backup is already on this device and every backup setting key is already set here.
- **Path:**
  1. **App** shows "Everything in this backup is already on this device. Nothing needs restoring." and offers **Choose another file**. The back button returns to Data.
- **Ends:** J1.2.

### E8: Cannot save

- **Branches from:** J1.7. **When:** the write fails, for example because the device is out of storage space.
- **Path:**
  1. **App** shows "Could not restore the backup. Nothing was changed. Please try again." and enables both buttons.
- **Ends:** J1.5 with the same preview.

### E9: Data changed since the preview

- **Branches from:** J1.7. **When:** another window has changed the event log or settings since J1.4, so the events or settings to add, or the result of combining them, differ from the preview.
- **Path:**
  1. **App** writes nothing and repeats the checks of J1.4 against the current data, without reading the file again.
  2. **App** shows "Data on this device changed while you were deciding. Check the new numbers and restore again." above the new preview. A combination that now fails shows E5 or E6 instead, and a backup that now adds nothing shows E7.
- **Ends:** J1.5 with the new preview, or the end of E5, E6 or E7.

### E10: Repeat the action

- **Branches from:** J1.6. **When:** the person activates **Restore** twice in quick succession.
- **Path:**
  1. **App** ignores the second activation.
- **Ends:** J1.7 with one write.

### E11: Leave before restoring

- **Branches from:** J1.4, J1.5. **When:** the person navigates away or closes the page.
- **Path:**
  1. **App** lets the person leave without a warning and discards the file contents and preview.
- **Ends:** The task ends without restoring.

### E12: Close the page during the write

- **Branches from:** J1.7. **When:** the person closes the tab or the app while "Restoring…" is shown.
- **Path:**
  1. **App** either completes the whole write or none of it.
- **Ends:** The task ends. Opening **Restore backup** again with the same file leads to J1.5 if nothing was written, or to E7 if everything was.

## Reference

Each version rejects schedulingState on a card and stateBefore or stateAfter on a review. E3 identifies the event and field.

### Combining rules

Two devices can record distinct changes at the same time. Both survive, even with identical values. A later clock reading alone cannot show whether one person saw the other change. Version 1 preserves the recorded timestamps and supplies no general history of which edits incorporate others. Restore checks that the combined events can be replayed before saving.

| Rule | Detail |
| --- | --- |
| Events | An event is identified by its ID. A backup event whose ID and contents match an event on the device is already there and is skipped. A backup event whose ID is not on the device is added. An ID with different contents is a conflict (E5). |
| Event order | Added events keep their order in the backup file and follow the events already on the device. Rebuilding orders all events by time, then ID, so the order of addition does not change the result. |
| Settings | Merge each preference and the complete study session pair independently. Preserve unrecognised keys, adding missing ones. |
| Settings history | Preview and restore missing records separately. Matching IDs with different contents stop restore (E5a). |
| Nothing removed | No event or setting on the device is changed or removed. A note deleted on the device stays deleted, even when the backup still has it. |
| All or nothing | A restore adds every missing event and setting, or nothing. A partial restore is never offered. |
| Repeat | Restoring the same file again finds nothing new (E7). |

### Restore preview

| Line | Contents |
| --- | --- |
| File | The file name and the number of events in the backup. |
| Events | The number of events to add and the number already on this device. |
| Notes | Current notes on this device now and after restoring. |
| Decks | Show live counts before and after restore and the number of new deletion events. Include empty decks. Preserve identity, language pairs and note ownership. A retired ID stays retired even after restoring an older file. A replacement can reuse its name with a fresh ID. |
| Settings | Show additions and any choices needed before confirmation. |
| Action | **Restore N events**, **Restore N settings** when only settings and their history are new, or **Restore N settings history records** for history alone. |

### Format problems

E3 names the first problem found and where it is, counting events from 1 in file order.

| Problem | Text shown |
| --- | --- |
| Not valid UTF-8 or JSON | "The file is not valid JSON." |
| `version` is a number other than 1 or 2 | "Backup version N is not supported. It may come from a newer version of the app." |
| Repeated field name | "The backup repeats a field name." |
| Missing or invalid top-level field | "The backup is missing its events or settings, or has fields this app does not know." |
| Invalid event | "Event N of T has an invalid FIELD." |
| Invalid setting | "The setting KEY has an invalid value." |

### Problem reports

A **card** ID remains in use after its **note** is deleted. Preview identifies the second **card** creation in replay order and says the ID was already used in the **backup** (E4) or the combined history (E6). Identical copies of one **event** count once.

E4, E5 and E6 show which event caused the problem and where it is, so the person can tell whether the fault lies in the backup, on this device, or only in the combination.

| Part | Content |
| --- | --- |
| Where | "In the backup", "On this device", or both for E5. |
| Position | "event N of T", counting from 1 in backup file order or in the order events were added to this device. |
| Event | The kind of event in words (note added, note edited, note deleted, card added, review, review undone, deck changed, deck deleted), its date and time in the person's time zone, and the first 4 characters of its ID followed by "…". |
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
| "tries to delete Default" |
| "deletes a deck that still contains notes" |
| "refers to a deleted deck" |
| "deletes a deck that does not exist" |
| "gives two live decks the same name" |
| "uses a blank deck name" |
| "uses a name reserved for Default" |
| "renames Default" |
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
- **Check the backup alone first.** Rebuilding the backup on its own before combining it costs one more pass, but it separates a damaged file (E4) from a clash with this device (E6). The device's own log is already checked whenever an event is added to it.
- **Check again when writing.** Another window can add events between the preview and the write. Re-checking inside the write keeps the restore atomic. Showing a new preview (E9), rather than writing the new numbers silently, keeps the counts the person confirmed truthful.
- **Report a backup that cannot be rebuilt as an app fault.** A backup made by this app comes from a log that was checked as each event was added, so E4 means an app bug or a damaged file. The report holds event kinds and positions only, without content. E3, E5 and E6 describe the file or this device's data and are not reported.
- **Restoring alongside a study session.** Restoring is allowed while another window has a study session open. That window's next read or write sees the restored events. A review it appends between the preview and the write leads to E9, so the counts the person confirmed stay true.
- **Separate page from Back up data.** That page prepares a backup file as soon as it opens, which a person who only wants to restore does not need.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| H | E5a | Conflicting history records prevent every write and disclose no setting values. |
| H2 | E5b | Choosing an earlier session pair survives another restore of either branch. |
| 1 | J1 | 9 device events and a 1,284-event backup with no overlap produce 1,293 events, 131 notes, and the backup's card schedules and review history including undo. The device's 3 notes are unchanged. Two settings are added and the device's value of the shared key is kept. |
| 2 | J1 into an empty device | Restoring a backup on an empty device reproduces exactly the notes, cards, decks, schedules, reviews and settings rebuilt from the backup. |
| 3 | J1 with overlap | A backup sharing 1,000 identical events with the device adds only the other 284. The preview says "284 to add · 1,000 already on this device". |
| 4 | J1 with deletions | A note deleted on the device after the backup stays deleted after restoring. |
| 5 | J1 with settings only | Every event already present and one missing setting key gives **Restore 1 setting**, which adds that key and no events. |
| 6 | E1 | Dismissing the picker shows no message and reads nothing. |
| 7 | E2 | A failed file read shows the read message and writes nothing. |
| 8 | E3 | Invalid JSON, version 3, an unknown top-level field, an invalid timestamp in event 13 and an invalid setting each show the matching text from the format problems table. Nothing is written. |
| 9 | E4 | A backup whose event 1,042 reviews a missing card names that event, its position, kind, date and short ID, says "In the backup", and writes nothing. |
| 10 | E5 | One event ID with different contents names both positions and writes nothing, including none of the other new events. |
| D1 | J1 | Round-trip an empty deck and a renamed deck with notes, cards and reviews. A version 1 file preserves Default’s non-English base language. |
| D2 | J1, E7 | Delete an empty deck and reuse its name. Repeated restores and a pre-deletion backup leave only the replacement visible and both identities in history. |
| D3 | E4, E6 | Reject deletion of Default, a deletion conflicting with a note, blank names, renaming Default, using its reserved name before it exists and duplicate live names after trimming and lowercasing. Explain the conflict and write nothing. |
| 11 | E6 | A German default deck in the backup and a French one on the device show the deck language reason with the backup event's position, and write nothing. |
| 12 | E7 | Restoring the same file twice writes nothing the second time and shows the already restored message. |
| 13 | E8 | A failed write leaves stored events and settings unchanged, keeps the preview, and lets the person try again. |
| 14 | E9 | An event added in another window after the preview causes a new preview with new counts and no write. A conflicting event added there leads to E5. Another window restoring the same file first leads to E7. |
| 15 | E10 | Two rapid selections of **Restore** produce one write. |
| 16 | E11 | Leaving during the check or at the preview writes nothing and shows no late announcement. |
| 17 | E12 | A write interrupted by closing the page leaves either all of the new events and settings or none. |
| 18 | E4–E6 | Problem reports contain no note text, tags or setting values. **Copy details** copies full event IDs. A refused copy shows the same full details, focused and selected. |
| 19 | J1 and E1–E12 | Works offline and by keyboard on narrow and desktop layouts. Progress, the preview, results and problems are announced. |
| 20 | J1 | A 20,000-event backup restores into a 1,000-event device on desktop and phone. |
