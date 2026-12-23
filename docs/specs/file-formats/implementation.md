# File formats

The codecs described here operate on local strings; they do not themselves read files or write to storage. See [behaviour](behaviour.md).

## JSON backup

[Back up data](../backup-data/behaviour.md) prepares and checks the file locally before handing it to the browser or device.

`writeJsonBackup(events, settings, settingsHistory, savedLexemes)` produces a version 2 JSON object with `version`, `events` in append order, `settings`, `settingsHistory` and `savedLexemes`. Each saved entry contains a validated lexeme with a unique ID, a lexicon version (a valid legacy `YYYY-MM-DD` date or a fixed UTC publication timestamp such as `2026-12-23T09:15:30.000Z`) and a boolean `inLexicon`. Version 2 readers treat an absent array as empty. Version 1 excludes this field. It includes the event log, including deleted content and undone reviews, as well as settings. A card records its ID, schema version, note ID and type. Each note carries its deck ID, targetText and meaning. The optional `grammar` object records explicit choices such as `{"pos":"noun","gender":"mf","number":"pl"}`. Validate keys and values against the language pack. Absence means no recorded grammar. The deck supplies targetLanguageCode and baseLanguageCode. `deckChanged` carries a full deck for creation or renaming. `deckDeleted` carries the retired deckId. Readers that do not recognise this event reject backups containing it. A review records its ID, schema version, card ID, timestamp, grade and optional elapsedTimeMs. Both versions reject schedulingState, stateBefore and stateAfter as unknown fields. Replay derives schedules from card addition times and active reviews.

`readJsonBackup(text)` validates the format and returns its contents without changing storage. It rejects unsupported versions, unknown structural fields, duplicate JSON object keys and invalid values. Backup 1 accepts only event 1 and plain settings. Backup 2 accepts event 1 and 2 together. Both retain version 1 review payloads. Deck, note and card payloads require version 2. Invalid JSON throws a `SyntaxError`. Format faults throw `BackupFormatError` with the path of the first invalid value, such as `$.events[12].timestamp`, plus the event count and an unsupported version number where known. It does not check event references, replayability, or scheduler compatibility. [Restore a backup](../restore-backup/behaviour.md) does that and merges the log in one atomic write; parsing a backup alone is not a restore.

### Compatibility and replay

Older readers reject backup 2. This reader preserves each event as supplied, including IDs and payloads. Version 1 ancestry is unknown. Its reported time is unknown except for reviews. Never infer either from replay order.

Event 2 requires `parentIds` and a UTC millisecond `reportedAt`, except that reviews use only `review.timestamp`. Reported time cannot exceed ordering time. Parent IDs are distinct, strictly earlier changes in the same note, deck or link history. A note edit, note deletion or deck deletion needs a parent. Creation, independent reviews and undo have none. Ordinary edits cite the visible version under the write lock. References to required objects in the payload remain prerequisites, checked during replay. An atomic capture batch retains its common ordering time and ordered IDs. An undo must reference a preceding review. Version 1 retains its original replay rules.

The separate `settingsHistory` contains `version: 1` and a `records` array. Each record has an immutable ID, UTC ordering timestamp, kind (`entry` or `decision`) and opaque JSON `data`. Preserve untagged payloads unchanged. For `format: setting-v1`, restore interprets the setting key, complete value, parent IDs, reported time, initial flag and selected parent for a decision.

Verify mixed backups, invalid ancestry and recovery in [schema tests](../../../tests/schema-evolution.test.ts).

## CSV and TSV notes

`writeNotes(notes, delimiter)` and `readNotes(text, delimiter)` use comma by default; pass a tab for TSV. Both use the same explicitly selected delimiter. The header is `eidetic-notes-v3,id,schemaVersion,targetText,meaning,targetLanguageCode,baseLanguageCode,context,source,tags,grammar`. The grammar cell contains a JSON object or `null`. Readers also accept version 2 without this final column. Data rows have an empty first cell. Optional `context` and `source` cells contain a JSON string or `null` for absence, and `tags` contains a JSON array of strings. CSV quoting handles delimiters, quotes and line breaks. Each file row carries the two distinct language codes from the owning deck in place of its deck ID. Cards, scheduling, deck settings and history belong in a JSON backup.

`readNotes` remains a strict reader for this specific round-trip format, not a generic spreadsheet or Anki importer. The separate [note import specification](../note-importing/behaviour.md) describes the supported simple layout, app layout, duplicate handling and language assignment; importing is not restoring a backup. Spreadsheet programs may interpret cells beginning with formula characters; use caution opening untrusted files. Use JSON for a complete backup.