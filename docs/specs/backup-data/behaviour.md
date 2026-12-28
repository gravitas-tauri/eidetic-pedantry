# Back up data

Status: planned. [Implementation](implementation.md).

## Purpose

A person wants to recover their study history and progress if their browser clears local storage. They keep a [backup](../../glossary.md) outside the app. Spreadsheet export, editing notes in bulk and [importing notes](../note-importing/behaviour.md) are separate tasks. [Restoring a backup](../restore-backup/behaviour.md) is a separate journey.

## Save a copy

- I open **Settings → Back up data**. While the dialog prepares and checks the file, Save backup is unavailable.
- I see “Backup ready · 128 notes · 1,284 events” and “Your backup includes deleted notes, review history and settings. It is not encrypted. Keep it private.”
- I choose **Save backup** once. The browser downloads it or my device offers sharing.
- Focus moves to “Check that your backup is in Downloads or where you chose to save it.” I check the file and close the dialog to return to Settings.

## If I cannot save

- With no events, settings or settings history I see “Nothing to back up yet.” Deleted notes still count towards history.
- Preparation reads the file back and compares every event in order and all settings with the original reads. A read, encoding or verification error discards the file and offers a fresh attempt.
- Cancelling sharing or a delivery failure lets me retry with the same checked file. Repeated taps during delivery have no effect.
- Closing before delivery discards pending results and the prepared file without warning. Local data stays unchanged.

## Reference

### How the app saves the file

The person always selects **Save backup**. The app chooses the delivery method on selection.

| Where the app runs | What happens |
| --- | --- |
| Browser tab on a computer or phone | The browser starts a direct download, even on a phone that supports sharing. Browser preferences determine whether it uses Downloads or asks for a location. |
| Installed app running in its own window with support for sharing this JSON file | The device opens its share sheet with the backup attached. For example, on an iPhone the person can choose **Save to Files**, pick a folder and tap **Save**. The browser's Share icon is unnecessary. |
| Installed app without support for sharing this file | The app requests a direct download. Dismissing an open share sheet never starts a download. |

### Backup rules

| Rule | Detail |
| --- | --- |
| Format | [JSON version 2](../file-formats/implementation.md#json-backup), including separate settings history and all saved lexemes, excluding lexicon checks, UTF-8 without a byte order mark. The suggested name is `eidetic-pedantry-backup-YYYY-MM-DD.json` using the local date when preparation starts. |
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

## Acceptance examples

- One dated JSON file preserves all 1,284 events in order and all settings. Replaying a valid fixture reproduces notes, decks, cards, schedules and review history including undo.
- In an installed app with file sharing, **Save backup** opens the share sheet with the checked file and starts no download. After delivery, **Save backup** is disabled and the reminder to check the file has focus.
- Empty log and empty settings disable **Save backup**. I can still close the dialog.
- Zero current notes still yields all 1,412 events, including deleted content.
- Count, log, settings or encoding failure offers no file. Retry reads fresh counts.
- Unreadable JSON, reordered events, a changed value at equal count or missing settings prevent delivery.
- Cancellation allows sharing the same file again without an error.
- Either delivery failure permits retry without reporting success.
- Leaving during a read or after preparation causes no delivery or late announcement.
- Two rapid selections start one delivery.
- Event 1,285 committed after the log read is absent. A setting committed before the settings read is present.
- No storage writes. Offline keyboard use and announcements cover progress, results and errors.
- A 20,000-event backup completes with the check enabled on desktop and phone.
- Zero events and one saved setting produce a backup containing that setting.
- In a browser or without JSON sharing, **Save backup** requests one download and opens no share sheet.
