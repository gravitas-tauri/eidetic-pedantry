# Event log

Status: current. [Behaviour](behaviour.md).

## Where the records live

[Local storage](../local-storage/implementation.md) appends immutable [**events**](../../glossary.md#event) to the IndexedDB `events` store in a transaction. The storage key records append order on this device. The **event** ID identifies the action across devices.

The core validates and replays the history. Screens read the resulting [**derived state**](../../glossary.md#derived-state). The [JSON **backup**](../../file-formats.md#json-backup) carries the same **events** alongside separate settings, settings history and [**saved lexemes**](../../glossary.md#saved-lexeme).

## Event catalogue

Each row lists **all fields specific to that action**. They sit alongside the [common fields](#common-fields) in the same object. The nested records below have their own [**schema versions**](../../glossary.md#schema-version).

### Decks and notes (R1)

| Type | Payload | Replay |
| --- | --- | --- |
| `deckChanged` | `deck` | Create the [**deck**](../../glossary.md#deck) or change [the details that differ](#deck-changes-from-another-device-r1-r3). Its language pair is fixed once it has held a [**note**](../../glossary.md#note). |
| `deckDeleted` | `deckId` | Remove the **deck** [unless it holds **notes**](#deck-changes-from-another-device-r1-r3). Reject an unknown ID. |
| `deckSeparated` | `eventId`, `deckId`, `newDeckId` | Read `newDeckId` [in place of `deckId`](#decks-that-share-an-id-r1-r3) in the **event** `eventId`. Requires **event** version 2. Reject it if that **event** does not name `deckId`. |
| `noteAdded` | `note` | Create a **note** in an existing **deck**. Reject an ID already in use. |
| `noteEdited` | `note` | Replace an existing **note**. A move requires the same languages in the same direction. |
| `noteDeleted` | `noteId` | Hide the **note**, its current link and its [**cards**](../../glossary.md#card) [until a change cites the deletion](#deletions-from-another-device-r1r3). Reject an unknown ID. Keep past **events**. |

A **deck** record (schema 2) contains `id`, `schemaVersion`, `name`, `targetLanguageCode` and `baseLanguageCode`. The two codes must differ. Optional `cardTypes` lists one or both of `recognition` and `production` without duplicates. Omission means recognition only. Study and capture ignore it. Optional `description` is a nonblank trimmed string. Omit it when blank.

A **note** record (schema 2) contains `id`, `schemaVersion`, `deckId`, nonblank `targetText` and `meaning`, and a string array `tags`. Optional fields are `context`, `source` and `grammar`.

Only explicit choices go into `grammar`, for example `{"pos":"noun","gender":"mf","number":"pl"}`. Validate them against the [**language pack**](../../glossary.md#language-pack). Read inherited values from the [linked word](../linking-notes-to-lexemes/implementation.md).

### Deletions from another device (R1–R3)

Another device can keep using a **note** without knowing that it was deleted, so replay keeps the hidden **note** and its **cards** and applies later changes to them.

- A **note** is deleted while any `noteDeleted` lacks a later change that cites it in `parentIds`. Two independent deletions therefore agree, and one decision can cite both.
- A `noteEdited` that cites every such deletion restores the **note** with its link, **cards** and schedules. Edits that cite none of them update the hidden **note** only.
- Accept [**reviews**](../../glossary.md#review), new **cards**, **card** choices and link changes for a hidden **note**. Use its **deck**’s languages even if that **deck** is also deleted.
- Version 1 records cite nothing, so a version 1 edit never restores a **note**.
- Reject the same changes when this device appends them itself, because a screen can be out of date. Check this under the write lock. Combined histories have no such check.
- Replay leaves the **note** deleted while an edit competes, so that a stored history always opens. [**Restore**](../../glossary.md#restore) and [**sync**](../../glossary.md#sync) look for competing edits before they write.

### Deck changes from another device (R1, R3)

Replay works out each **deck** from all of its changes, and never rejects a combination for what another device did.

- Each `deckChanged` holds the whole **deck**. Compare it with the **deck** that its [**parents**](../../glossary.md#parent) and their ancestors give, and count it only for the name, description or `cardTypes` that differ. Apply the differences in replay order, so the later change to one detail wins.
- A `deckChanged` without **parents** is a creation, or a version 1 record with unknown ancestry. Start from the last of these. It never undoes a change that has **parents**. Two version 1 changes cannot be told apart from two creations, so the later one applies whole.
- A **deck** is deleted while any `deckDeleted` lacks a later change that cites it, unless a current **note** belongs to it.
- After that, number **decks** that share a name, ignoring case, in order of their first `deckChanged`. Skip numbers that give a name another **deck** holds. The number is never stored.
- [Local commands](../managing-decks/implementation.md#boundaries-and-design) reject what an out-of-date screen could cause.

### Decks that share an ID (R1, R3)

Every device once gave its first **deck** the ID `default`, so two histories can use it for different languages. A **note** records only the **deck** ID, so the combined history alone cannot show which **deck** it meant.

- When histories combine, compare the languages that each gives the ID. The ID is disputed if they differ, or if any history already holds a separation of it.
- For every pair, including the earliest, add one `deckSeparated` for every `deckChanged`, `deckDeleted`, `noteAdded`, `noteEdited`, `filterSaved` and `filterDeleted` that names the ID in the histories using that pair. The new ID is the old one followed by both language codes, such as `default-it-en`.
- Derive the record’s ID from the new **deck** ID and the **event** ID, and copy that **event**’s time. Any device then records the same separation.
- Apply separations before checking ancestry or replaying. The original **events** never change.
- The new ID depends only on the old one and the languages. If the earliest **deck** kept the old ID, a third device could change which one that is after another had recorded its answer.
- The first **deck** separated from an ID keeps the name Default. Show any other that is still called Default under the name of its [**target language**](../../glossary.md#target-language), then number equal names. Like a number, this name is never stored.
- A device that has not combined yet keeps using the old ID. Its later **events** are separated the next time.
- Code that reads **deck** IDs from stored **events** must apply separations first.

This adds one small **event** for each one separated, once.

### Lexeme links (R1)

The **note** must exist. Its latest decision in replay order determines the current link.

| Type | Payload | Replay |
| --- | --- | --- |
| `noteLinked` | `noteId`, `lexemeId`, `side`, `via` | Link a [**lexeme**](../../glossary.md#lexeme) in the **target language**. Require `side` equal to `target` and `via` equal to `person` or `import`. |
| `noteUnlinked` | `noteId` | Remove the link and record that it was unlinked. Used by Clear choice and Undo. |
| `noteLinkDeclined` | `noteId` | Historical. Same effect as `noteUnlinked`. Current versions do not write it. |

`via` is historical detail and affects no behaviour. The [linking design](../linking-notes-to-lexemes/implementation.md#boundaries-and-design) defines when notes link automatically.

### Saved filters

Version 2 `filterSaved` and `filterDeleted` **events** carry a `filter` with a nonblank name and normalised practice criteria. Optional `wordTypes` lists one or more of `noun`, `verb` and `adj` without duplicates. Omit it when unrestricted. Use empty parents and replay in log order. Upsert or remove by criteria. Replace changed criteria with a deletion and save in one transaction. Keep the target on collision. The JSON **backup** carries both operations. Test replay after restore and histories without filters.

### Cards and generated questions (R2)

| Type | Payload | Replay |
| --- | --- | --- |
| `cardAdded` | `card` | Require an existing **note** and an unused **card** ID. Initialise the schedule at the **event** timestamp. |
| `formChoiceChanged` | `cardId`, `requested` | Set a boolean on an existing generated **card**. Requires **event** version 2. |

A **card** record (schema 2) contains `id`, `schemaVersion`, `noteId`, `type` and optionally `form`. The **deck** follows the **note**. Omit `deckId` and `requested`.

- Without `form`, ordinary types are `recognition` and `production`. Readers also accept reserved types `cloze`, `gender`, `conjugation`, `declension` and `listening`.
- With `form`, use `article`, `plural`, `conjugation`, `declension` or `agreement`. Store the target-language `lexemeId`, nonblank strings `features` and `prompt`, and an ordered array `answers` with at least one answer. Answers must be distinct and nonblank.

Reject a second generated question with the same `noteId`, `type`, `form.lexemeId` and `form.features`, even under a different ID. Accept historical `formChoiceChanged` records for compatibility. Study creates **cards** without recording editor choices. Ignore the legacy flag for selection. [Study eligibility](../study-session/implementation.md#grammar-practice) also depends on the current link.

### Reviews and undo (R2)

| Type | Payload | Replay |
| --- | --- | --- |
| `cardReviewed` | `review` | Require an existing **card**. Apply the [**grade**](../../glossary.md#grade) unless undone. |
| `reviewUndone` | `reviewEventId` | Exclude the referenced `cardReviewed` **event** from scheduling. |

A **review** record (schema 1) contains `id`, `schemaVersion`, `cardId`, `timestamp` and `grade` (`again`, `hard`, `good` or `easy`). Optional `elapsedTimeMs` is a finite, nonnegative duration in milliseconds.

In this example the undo targets `e7`, the **event** ID. The nested **review** has its own ID, `r3`.

```json
[
  {
    "id": "e7",
    "schemaVersion": 2,
    "type": "cardReviewed",
    "timestamp": "2026-12-23T09:00:00.001Z",
    "parentIds": [],
    "review": {
      "id": "r3",
      "schemaVersion": 1,
      "cardId": "c1",
      "timestamp": "2026-12-23T09:00:00.000Z",
      "grade": "good"
    }
  },
  {
    "id": "e8",
    "schemaVersion": 2,
    "type": "reviewUndone",
    "timestamp": "2026-12-23T09:00:05.000Z",
    "reportedAt": "2026-12-23T09:00:05.000Z",
    "parentIds": [],
    "reviewEventId": "e7"
  }
]
```

## Common fields

| Key | Meaning |
| --- | --- |
| `id` | Nonempty string unique to the action. |
| `type` | One of the names in the catalogue. |
| `schemaVersion` | **Event** version 1 or 2, independent of the file and nested record versions. |
| `timestamp` | [**Ordering time**](../../glossary.md#ordering-time) in UTC with millisecond precision. |
| `parentIds` | Version 2 only. Required array of **parent** **event** IDs. |
| `reportedAt` | Version 2 only. Required UTC device time except on `cardReviewed`, which uses only `review.timestamp`. |

### Time and ancestry (R1, R3)

In version 1, ancestry is unknown. Only **reviews** have a known [**reported time**](../../glossary.md#reported-time) and it must equal the **event** timestamp. Preserve these records without inferring missing values.

In version 2, **reported time** cannot exceed **ordering time**. If the device clock lags, advance **ordering time** past dependencies while preserving the original reading. An atomic capture can share one timestamp across actions whose IDs sort in dependency order.

Each **parent** must be distinct and strictly earlier in the same history. A **note**, its [**lexeme link**](../../glossary.md#lexeme-link) and its **deck** each have separate histories. Ordinary edits cite the visible version under the write lock. A **note** edit or deletion cites every [**head**](../../glossary.md#head) whose contents equal the visible **note**, because devices can make the same edit independently. It leaves out **heads** with different contents, so they still need reconciliation. A **deck** change cites every **head**, because the visible **deck** combines them all.

| Version 2 actions | Allowed **parents** |
| --- | --- |
| `noteEdited`, `noteDeleted`, `deckDeleted` | At least one. |
| `deckChanged`, `noteLinked`, `noteUnlinked`, `noteLinkDeclined` | Empty for a root, otherwise earlier changes in that history. |
| All other actions | Empty array. |

A reference can still be required when the array is empty. For example, a version 2 undo must have a strictly later timestamp than its target. Version 1 requires the target to exist anywhere in the log.

## Replay and restore

1. Combine histories by **event** ID. Collapse identical copies, ignoring object key order but preserving array order. Reject conflicting copies.
2. Sort by **ordering time**, then **event** ID. Validate ancestry and collect undo targets before applying changes.
3. Apply the catalogue rules in order. Validate references even for undone **reviews**.
4. Apply active **reviews** by **reported time**, breaking ties by **event** ID. The [**scheduler**](../scheduling/implementation.md) rebuilds [**scheduling state**](../../glossary.md#scheduling-state). Reject stored `schedulingState`, `stateBefore` and `stateAfter` in [**backups**](../../glossary.md#backup).

[**Restore**](../restore-backup/implementation.md) checks the combined history before committing. Invalid references, incompatible schedules or conflicting generated questions prevent the write.

Full replay reads the entire history. Sorting takes O(n log n) time and the working sets grow with the number of **events**. Deletion and undo do not shrink the log, and replay holds deleted **notes** and **cards** in memory until it ends.

## Verification and evolution

When changing an action, update this catalogue, its behaviour and the affected feature spec. Check [file compatibility](../../file-formats.md#compatibility-and-replay) before writing new fields. Older readers reject unknown keys and types.

| Rules | Tests | Check |
| --- | --- | --- |
| R1 | `events.test.ts`, `deck-restore.test.ts` | Creation, replacement, deletion and invalid references. |
| R2 | `form-cards.test.ts`, `events.test.ts` | Question identity, selection, independent schedules and undo. |
| R3 | `log.test.ts`, `schema-evolution.test.ts` | Duplicate IDs, mixed versions, ordering and invalid ancestry. |
| R1, R3 | `deck-changes.test.ts` | **Decks** changed on two or three devices, in every order, through **sync** and **restore**. |
| R1–R3 | `note-deletions.test.ts` | Deletions combined with later use, decisions, deleted **decks** and rejected local changes. |
| R1–R3 | `json-backup.test.ts`, `restore.test.ts`, `restore-storage.test.ts` | Round trips, combined replay and failure without partial writes. |
