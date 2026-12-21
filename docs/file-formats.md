# File formats

The codecs described here operate on local strings; they do not themselves read files or write to storage. The format details are initial decisions for FD-14, not compatibility claims for third-party tools.

## JSON backup

[Back up data](specs/backup-data/behaviour.md) prepares and checks the file locally before handing it to the browser or device.

`writeJsonBackup(events, settings)` produces a version 1 JSON object with `version`, `events` in append order, and `settings`. It includes the event log, including deleted content and undone reviews, as well as settings. A card records its ID, schema version, note ID and type. Each note carries its deck ID, targetText and meaning. The deck supplies targetLanguageCode and baseLanguageCode. `deckChanged` carries a full deck for creation or renaming. `deckDeleted` carries the retired deckId. Readers that do not recognise this event reject backups containing it. A review records its ID, schema version, card ID, timestamp, grade and optional elapsedTimeMs. Version 1 rejects schedulingState, stateBefore and stateAfter as unknown fields. Replay derives schedules from card addition times and active reviews.

`readJsonBackup(text)` validates the format and returns its contents without changing storage. It rejects unsupported versions, unknown structural fields, duplicate JSON object keys and invalid values. The envelope, events and reviews use version 1. Deck, note and card payloads require version 2. Invalid JSON throws a `SyntaxError`. Format faults throw `BackupFormatError` with the path of the first invalid value, such as `$.events[12].timestamp`, plus the event count and an unsupported version number where known. It does not check event references, replayability, or scheduler compatibility. [Restore a backup](specs/restore-backup/behaviour.md) does that and merges the log in one atomic write; parsing a backup alone is not a restore.

## CSV and TSV notes

`writeNotes(notes, delimiter)` and `readNotes(text, delimiter)` use comma by default; pass a tab for TSV. Both use the same explicitly selected delimiter. The header is `eidetic-notes-v2,id,schemaVersion,targetText,meaning,targetLanguageCode,baseLanguageCode,context,source,tags`; data rows have an empty first cell. Optional `context` and `source` cells contain a JSON string or `null` for absence, and `tags` contains a JSON array of strings. CSV quoting handles delimiters, quotes and line breaks. Each file row carries the two distinct language codes from the owning deck in place of its deck ID. Cards, scheduling, deck settings and history belong in a JSON backup.

`readNotes` remains a strict reader for this specific round-trip format, not a generic spreadsheet or Anki importer. The separate [note import specification](specs/note-importing/behaviour.md) describes the supported simple layout, app layout, duplicate handling and language assignment; importing is not restoring a backup. Spreadsheet programs may interpret cells beginning with formula characters; use caution opening untrusted files. Use JSON for a complete backup.