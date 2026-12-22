# Back up data: functional specification

Status: current. [#124](https://github.com/gravitas-tauri/eidetic-pedantry/issues/124). Issue: [#56 (UC-31)](https://github.com/gravitas-tauri/eidetic-pedantry/issues/56). Design: [implementation](implementation.md).

## Purpose

A person wants to recover their study history and progress if their browser clears local storage. They keep a [backup](../../glossary.md) outside the app. Spreadsheet export, editing notes in bulk and [importing notes](../note-importing/behaviour.md) are separate tasks. [Restoring a backup](../restore-backup/behaviour.md) is a separate journey.

## Where it fits

From Data the person opens **Back up data**. They save the file through the browser or the device's share sheet and return to Data with the back button.

```mermaid
flowchart TD
  J1s1["J1.1 Data"] --> J1s2["J1.2 Back up data"]
  J1s2 -->|Empty| E1["E1 Nothing to back up"] --> J1s1
  J1s2 -->|All notes deleted| E2["E2 History remains"] --> J1s3
  J1s2 --> J1s3["J1.3 Build and check"]
  J1s2 -->|Read fails| E3["E3 Cannot create backup"]
  J1s3 -->|Encoding fails| E3
  E3 -->|Try again| J1s2
  J1s3 -->|Check fails| E4["E4 Discard file"] -->|Try again| J1s2
  J1s3 --> J1s4["J1.4 Backup ready"] --> J1s5["J1.5 Save backup"]
  J1s5 --> J1s6(["J1.6 Browser download or device share sheet outside app"])
  J1s6 -->|Share dismissed| E5["E5 Cancelled"] --> J1s5
  J1s6 -->|Refused| E6["E6 Cannot deliver"] --> J1s5
  J1s6 --> J1s7["J1.7 Check location"] --> J1s8["J1.8 Return to Data"]
  J1s2 & J1s3 & J1s4 -->|Leave| E7["E7 Leave page"]
  J1s6 -->|Repeat selection| E8["E8 Ignore repeat"] --> J1s6
  J1s2 -->|Concurrent edit| E9["E9 Keep read order"] --> J1s3
```

## Journey J1: Save a backup

**Who and when.** A learner with 128 current notes and 1,284 events wants a copy before clearing browser data.

**Start.** Data.

1. **Person** selects **Back up data**.
2. **App** shows "Preparing backup…" with **Save backup** disabled. It reads the event log and settings and counts the current notes.
3. **App** prepares the [backup](#reference) in memory, reads it back and compares every event in order and every setting with the data it read.
4. **App** shows "Backup ready · 128 notes · 1,284 events" and "Your backup includes deleted notes, review history and settings. It is not encrypted. Keep it private." It enables **Save backup**.
5. **Person** selects **Save backup**.
6. **App** disables the button and hands the checked file to the [browser or device](#how-the-app-saves-the-file).
7. **App** moves keyboard focus to the message "Check that your backup is in Downloads or where you chose to save it."
8. **Person** checks the file and selects the back button, "Back to Data".

**End.** The person is on Data with a copy outside the app. Stored data is unchanged.

**Paths that leave this journey:** E1, E2 and E9 (J1.2), E3 (J1.2–J1.3), E4 (J1.3), E5, E6 and E8 (J1.6), E7 (J1.2–J1.4).

## Exception paths

All paths leave stored data unchanged.

### E1: Nothing to back up

- **Branches from:** J1.2. **When:** the event log, settings and settings history are all empty.
- **Path:**
  1. **App** disables **Save backup** and shows "Nothing to back up yet. Add a note first."
  2. **Person** selects the back button.
- **Ends:** Data, without a file.

### E2: History remains

- **Branches from:** J1.2. **When:** there are no current notes but the event log contains deletions.
- **Path:**
  1. **App** includes all 1,412 events in preparation despite the count of zero current notes.
- **Ends:** J1.3 with the full history available.

### E3: Cannot create backup

- **Branches from:** J1.2, J1.3. **When:** a read fails or the data cannot be encoded in the backup format.
- **Path:**
  1. **App** discards partial results and shows "Could not create the backup. Please try again."
  2. **Person** selects **Try again**.
- **Ends:** J1.2 with a fresh read and no file offered.

### E4: Backup fails the check

- **Branches from:** J1.3. **When:** the backup cannot be read back or its contents differ.
- **Path:**
  1. **App** discards the file and shows "The backup could not be checked, so it was not saved. Please try again."
  2. **Person** selects **Try again**.
- **Ends:** J1.2 without a file.

### E5: Share sheet dismissed

- **Branches from:** J1.6. **When:** the person cancels sharing.
- **Path:**
  1. **App** shows "Sharing cancelled."
- **Ends:** J1.5 with the checked file available in memory.

### E6: Device refuses the file

- **Branches from:** J1.6. **When:** the browser or device reports a delivery failure.
- **Path:**
  1. **App** shows "Could not hand the backup to your device. Please try again."
- **Ends:** J1.5 with the checked file available for another attempt.

### E7: Leave before delivery

- **Branches from:** J1.2, J1.3, J1.4. **When:** the person navigates away or closes the page.
- **Path:**
  1. **App** lets the person leave without a warning and discards pending results and any prepared file.
- **Ends:** Task ends without delivery.

### E8: Repeat the action

- **Branches from:** J1.6. **When:** the person activates **Save backup** twice in quick succession.
- **Path:**
  1. **App** ignores the second activation and keeps the button disabled.
- **Ends:** J1.6 continues with one delivery.

### E9: Another window changes the data

- **Branches from:** J1.2. **When:** another window appends an event or changes settings during the reads.
- **Path:**
  1. **App** keeps the values obtained in [read order](#reference).
- **Ends:** J1.3 without altering the other window's work.

## Reference

### How the app saves the file

The person always selects **Save backup**. The app chooses the delivery method at J1.6.

| Where the app runs | What happens |
| --- | --- |
| Browser tab on a computer or phone | The browser starts a direct download, even on a phone that supports sharing. Browser preferences determine whether it uses Downloads or asks for a location. |
| Installed app running in its own window with support for sharing this JSON file | The device opens its share sheet with the backup attached. For example, on an iPhone the person can choose **Save to Files**, pick a folder and tap **Save**. The browser's Share icon is unnecessary. |
| Installed app without support for sharing this file | The app requests a direct download. Dismissing an open share sheet never starts a download. |

### Backup rules

| Rule | Detail |
| --- | --- |
| Format | [JSON version 2](../file-formats/implementation.md#json-backup), including separate settings history and all saved lexemes, excluding lexicon checks, UTF-8 without a byte order mark. The suggested name is `eidetic-pedantry-backup-YYYY-MM-DD.json` using the local date at J1.2. |
| Contents | All events in append order, including empty decks, deck creation, renaming and deletion, note edits and deletions, reviews and undo events, plus all settings and separate settings history, including decisions. Settings exclude credentials. Events preserve IDs, deck membership, optional note grammar, card addition times and review grades and times. Replay derives scheduling state. |
| Availability | A backup requires at least one event or one saved setting. Settings alone qualify because recreating them takes time. |
| Read order | Read the event log then a consistent snapshot of settings and settings history. Each read includes committed changes visible at that read. The reads can represent different moments. The counts and file reflect those reads. Later edits require reopening **Back up data**. |
| Access | Works offline without an account. Controls have accessible labels and keyboard support. Progress, results and errors are announced. Only one action can run at a time. |
| Persistence | The app writes nothing to local storage, including backup dates. The device controls saving after delivery. |

## Decisions

- Separate reads are sufficient because settings are independent of events. Revisit this decision before introducing a setting that affects how the app interprets an event.
- The event log preserves history and allows notes, decks and cards to be rebuilt without keeping a second copy of derived state.
- Reading back costs another pass over the file. It catches encoding errors and lost values before delivery. It cannot establish that every event reference is valid or that a future scheduler can replay the log.
- Preparing the file on entry lets one tap open the share sheet while the device still recognises the gesture. This costs a preparation pass even for someone who leaves without saving. The app cannot verify the final save, so it asks the person to check.
- Encryption needs a way to recover access after a lost passphrase. The privacy warning covers the unencrypted format. Reminders are deferred because tracking backup dates would require a write.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | One dated JSON file preserves all 1,284 events in order and all settings. Replaying a valid fixture reproduces notes, decks, cards, schedules and review history including undo. |
| 2 | J1 in a standalone app with file sharing | **Save backup** opens the share sheet with the checked file and starts no download. After delivery, **Save backup** is disabled and the message at J1.7 has focus. |
| 3 | E1 | Empty log and empty settings disable **Save backup**. The back button remains available. |
| 4 | E2 with J1 | Zero current notes still yields all 1,412 events, including deleted content. |
| 5 | E3 | Count, log, settings or encoding failure offers no file. Retry reads fresh counts. |
| 6 | E4 | Unreadable JSON, reordered events, a changed value at equal count or missing settings prevent delivery. |
| 7 | E5 | Cancellation allows sharing the same file again without an error. |
| 8 | E6 | Either delivery failure permits retry without reporting success. |
| 9 | E7 | Leaving during a read or after preparation causes no delivery or late announcement. |
| 10 | E8 | Two rapid selections start one delivery. |
| 11 | E9 | Event 1,285 committed after the log read is absent. A setting committed before the settings read is present. |
| 12 | J1 and E1–E9 | No storage writes. Offline keyboard use and announcements cover progress, results and errors. |
| 13 | J1 | A 20,000-event backup completes with the check enabled on desktop and phone. |
| 14 | J1 with settings only | Zero events and one saved setting produce a backup containing that setting. |
| 15 | J1 in a browser tab with sharing support or standalone without JSON sharing | **Save backup** requests one download and opens no share sheet. |
