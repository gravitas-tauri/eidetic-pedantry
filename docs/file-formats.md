# File formats

The codecs described here operate on local strings; they do not themselves read files or write to storage. The format details are initial decisions for FD-14, not compatibility claims for third-party tools.

## JSON backup

[Back up data](specs/backup-restore/behaviour.md) prepares and checks the file locally before handing it to the browser or device.

`writeJsonBackup(events, settings)` produces a version 1 JSON object with `version`, `events` in append order, and `settings`. It includes the event log, including deleted content and undone reviews, as well as settings. Scheduling data is preserved inside events; derived notes and cards are not separate backup records.

`readJsonBackup(text)` validates the format and returns its contents without changing storage. It rejects unsupported versions, unknown structural fields, duplicate JSON object keys and invalid values. Version 1 accepts version 1 event and model records. It does not check event references, replayability, or scheduler compatibility. A future restore flow must validate and merge the log and save changes safely; parsing a backup alone is not a restore or an atomic storage operation.

## CSV and TSV notes

`writeNotes(notes, delimiter)` and `readNotes(text, delimiter)` use comma by default; pass a tab for TSV. Both use the same explicitly selected delimiter. The header is `eidetic-notes-v1,id,schemaVersion,front,back,languageCode,context,source,tags`; data rows have an empty first cell. Optional `context` and `source` cells contain a JSON string or `null` for absence, and `tags` contains a JSON array of strings. CSV quoting handles delimiters, quotes and line breaks. This preserves note IDs and fields but not cards, scheduling, decks, settings or history.

`readNotes` remains a strict reader for this specific round-trip format, not a generic spreadsheet or Anki importer. The separate [note import specification](specs/note-importing/behaviour.md) describes the supported simple layout, app layout, duplicate handling and language assignment; importing is not restoring a backup. Spreadsheet programs may interpret cells beginning with formula characters; use caution opening untrusted files. Use JSON for a complete backup.