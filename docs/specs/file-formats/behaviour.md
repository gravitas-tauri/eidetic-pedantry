# Choosing a data file

Status: planned. [Implementation](implementation.md).

## Purpose

A learner chooses a file to recover history or add [**notes**](../../glossary.md#note). Checking its format alone never changes local data.

## Choose the right file

- To recover 12 notes and 30 reviews I open Settings → [Restore backup](../restore-backup/behaviour.md) and choose the JSON file. The app checks its version, events, settings and any separate settings history before trying to replay and merge it.
- A malformed or unsupported backup explains the format problem. I can choose another file.
- To add 12 notes from a spreadsheet I choose **+ Add notes → Import notes** in Library or a deck. The app checks the header, rows and encoded fields before [checking duplicates](../note-importing/behaviour.md).
- Broken quoting or an invalid encoded field identifies the row and stops the entire file. I can correct it and try again. Neither check writes data.

## Reference

JSON **backups** include the [**event log**](../event-log/behaviour.md) and settings. They can also contain [**saved lexemes**](../../glossary.md#saved-lexeme). CSV and TSV [**note files**](../../glossary.md#note-file) carry content and language pairs. They omit [**cards**](../../glossary.md#card), schedules and **review** history. The simple spreadsheet layout has its own [import rules](../note-importing/behaviour.md).

## Acceptance examples

- All 30 **reviews** reach **restore** checks before any write.
- All 12 rows reach import checks without restoring **reviews**.
- An unsupported **backup** version stops **restore**.
- A malformed app row stops the entire file.
