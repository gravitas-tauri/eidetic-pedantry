# Choosing a data file

Status: current. [Implementation](implementation.md).

## Purpose

A learner chooses a file to recover history or add [**notes**](../../glossary.md#note). Checking its format alone never changes local data.

## Where it fits

```mermaid
flowchart TD
  J1s1["J1.1 Choose a JSON backup"] --> J1s2["J1.2 Check backup structure"] --> R["Restore checks"]
  J2s1["J2.1 Choose an app note file"] --> J2s2["J2.2 Check rows"] --> I["Import checks"]
  J1s2 -->|Invalid format| E1["E1 Reject backup"]
  J2s2 -->|Malformed app row| E2["E2 Reject file"]
```

## Journey J1. Recover a library

**Start.** A learner has a [**backup**](../backup-data/behaviour.md) containing 12 **notes** and 30 [**reviews**](../../glossary.md#review).

1. **Person** selects the JSON file in [**Restore**](../../glossary.md#restore).
2. **App** checks the version, [**events**](../../glossary.md#event), settings and any separate settings history. Both original and mixed histories can be recovered. An unsupported version stops the operation before any write.

**End.** [**Restore**](../restore-backup/behaviour.md) checks whether the history can be replayed and merged. E1 leaves at J1.2.

## Journey J2. Bring in notes

**Start.** A learner has an app-format CSV file with 12 **notes**.

1. **Person** selects the file for **note** import.
2. **App** checks the header, row structure and encoded fields.

**End.** [**Note** import](../note-importing/behaviour.md) checks the **notes** and duplicates before saving. E2 leaves at J2.2.

## Exception paths

- **E1.** At J1.2 the [**backup**](../../glossary.md#backup) is malformed or unsupported. App explains the format problem. Person can choose another file at J1.1. Nothing is written.
- **E2.** At J2.2 an app-format row has broken quoting or an invalid encoded field. App identifies the row and stops the file. Person can retry at J2.1. Nothing is written.

## Reference

JSON **backups** include the [**event log**](../event-log/behaviour.md) and settings. They can also contain [**saved lexemes**](../../glossary.md#saved-lexeme). CSV and TSV [**note files**](../../glossary.md#note-file) carry content and language pairs. They omit [**cards**](../../glossary.md#card), schedules and **review** history. The simple spreadsheet layout has its own [import rules](../note-importing/behaviour.md).

## Acceptance scenarios

| Path | Expected |
| --- | --- |
| J1 | All 30 **reviews** reach **restore** checks before any write. |
| J2 | All 12 rows reach import checks without restoring **reviews**. |
| E1 | An unsupported **backup** version stops **restore**. |
| E2 | A malformed app row stops the entire file. |
