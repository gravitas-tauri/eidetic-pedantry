# File formats

Use [Restore backup](specs/restore-backup/behaviour.md) to recover history from JSON or [Import notes](specs/note-importing/behaviour.md) to add content from CSV or TSV. Checking either format leaves local data unchanged.

The codecs convert local strings to records and back. Callers handle file access and storage.

## JSON backup

[Back up data](specs/backup-data/behaviour.md) prepares and checks the file locally before handing it to the browser or device. `writeJsonBackup(events, settings, settingsHistory, savedLexemes)` writes a version 2 [**backup**](glossary.md#backup).

### Versions at a glance

The file, [**events**](glossary.md#event) and their payloads have separate versions.

| Field | Backup 1 | Backup 2 |
| --- | --- | --- |
| `version` | `1` | `2` |
| `events` | Version 1 only | Versions 1 and 2 can coexist |
| `settings` | Plain settings | Plain settings |
| `settingsHistory` | Excluded | Required, version 1 |
| `savedLexemes` | Excluded | Optional on read. Absence means an empty array. |

Both versions retain the full [**event log**](glossary.md#event-log) in append order, including deleted content and undone [**reviews**](glossary.md#review). The reader preserves each **event** ID and payload as supplied.

### Event records

Use the [event catalogue](specs/event-log/implementation.md#event-catalogue) for each payload and the [common fields](specs/event-log/implementation.md#common-fields) for version-specific requirements.

### Saved lexemes

Each [**saved lexeme**](glossary.md#saved-lexeme) entry contains three fields.

- `lexeme` holds a validated [**lexeme**](glossary.md#lexeme) with an ID unique within the array.
- `version` identifies the [**lexicon version**](glossary.md#lexicon-version). Accept a valid legacy date such as `2026-12-23` or a fixed UTC publication timestamp such as `2026-12-23T09:15:30.000Z`.
- `inLexicon` is a boolean.

### Settings history

`settingsHistory` contains `version: 1` and a `records` array. Each record has an immutable ID, a UTC ordering timestamp, a kind (`entry` or `decision`) and opaque JSON `data`.

Preserve untagged payloads unchanged. For `format: setting-v1`, [**restore**](glossary.md#restore) interprets the setting key, complete value, parent IDs, reported time and initial flag. A decision also identifies the selected parent. The key is a preference, `studySession` or `cardVisibility:` followed by a [**card**](glossary.md#card) ID.

### Reading and validation

`readJsonBackup(text)` checks the format and returns the contents without changing storage.

| Failure | Result |
| --- | --- |
| Invalid JSON syntax | `SyntaxError` |
| Unsupported version, unknown structural field, duplicate JSON key or invalid value | `BackupFormatError` with the first invalid path, such as `$.events[12].timestamp`. Include the event count and unsupported version number when known. |

### Compatibility and replay

Version 1 readers reject version 2 **backups**. Older readers also reject unfamiliar fields or **events**, even within a supported file version. This includes a **deck** with a `description` and a **saved filter** with `wordTypes`. Versions that predate recorded **card** visibility refuse to restore a history that contains it. Versions that reserve the name Default refuse a history that renames or deletes that **deck**, or gives its name to another. Versions that predate `deckSeparated` refuse a history that contains it. A **backup** using any of these cannot be restored in an app version that predates them. Current readers accept **backups** without them.

After structural validation, [restore checks](specs/restore-backup/implementation.md) apply the [replay rules](specs/event-log/implementation.md#replay-and-restore) to the combined history before writing any changes.

## CSV and TSV notes

`writeNotes(notes, delimiter)` and `readNotes(text, delimiter)` default to a comma. Pass a tab to both for TSV. CSV quoting handles delimiters, quotes and line breaks.

### Header and rows

The version 3 [**note file**](glossary.md#note-file) header is shown below. Version 2 uses `eidetic-notes-v2` and omits the final `grammar` column.

```csv
eidetic-notes-v3,id,schemaVersion,targetText,meaning,targetLanguageCode,baseLanguageCode,context,source,tags,grammar
```

| Column | Data row |
| --- | --- |
| First column | Empty |
| `targetLanguageCode`, `baseLanguageCode` | Two distinct language codes from the owning [**deck**](glossary.md#deck), in place of its ID |
| `context`, `source` | JSON string or `null` for an absent value |
| `tags` | JSON array of strings |
| `grammar` | JSON object or `null` |

### Scope and safety

`readNotes` accepts only the app’s round-trip format. The [note import specification](specs/note-importing/behaviour.md) covers the simple spreadsheet layout, app layout, duplicate handling and language assignment.

Use a JSON **backup** to preserve [**cards**](glossary.md#card), schedules, **deck** settings and history. These are absent from CSV and TSV **note files**.

Take care when opening untrusted files in spreadsheet programs. They may interpret cells beginning with formula characters as formulas.
