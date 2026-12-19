---
id: FD-21
title: Remove scheduling state from persisted events
labels: foundation, data
phase: 0
depends-on: UC-32
---

Stop storing scheduling state in the event log, backups and restores. Replay already rebuilds every card's schedule from the time the card was added and each review's grade and time, using the current scheduler. The stored states are unused copies: they make every event and backup bigger, tie permanent history to one scheduler's format, and can go stale (see #80).

The app is not deployed, so no compatibility with existing local data or backups is needed.

Changes behaviour from #12 (FD-07), #19 (FD-14), #26 (UC-01), #30 (UC-05), #47 (UC-22) and #56 (UC-31).

## Behaviour

- **Events.** `cardAdded` stores a card without `schedulingState`. `cardReviewed` stores a review without `stateBefore` or `stateAfter`. Every other review field (card, time, grade, optional elapsed time) is unchanged.
- **Replay.** A card's starting state is `scheduler.initialState(time the card was added)`, the `cardAdded` event's timestamp. Replay then applies each active review's grade and time in order, as it does now. An undone review is skipped.
- **Derived cards.** Notes, cards and decks rebuilt by replay still give each card its current scheduling state, for due dates, session selection and the due summary. The model separates the stored card record, with no scheduling state, from the derived card.
- **Writing events.** Adding a note, importing notes and grading a card stop calculating snapshots. Grading still validates the review by replaying the log with the new event before appending, as every append does now.
- **Backup format.** The JSON backup format version 1 is redefined without these fields. The reader rejects them as unknown fields, so a file made before this change is not a valid backup. Backing up writes the new shape.
- **Restore.** Restore checks and merges the new shape. A scheduler exception during replay is still reported as a located problem, but the reason "reviews a card whose scheduling data this app cannot use" is reworded, because cards no longer carry scheduling data. Proposed: "is a review the scheduler cannot apply".
- **Existing local data.** No migration. Developers clear the site's stored data. The IndexedDB schema version does not change.

## Acceptance criteria

- [ ] No persisted event, whether stored or in a backup, contains `schedulingState`, `stateBefore` or `stateAfter`.
- [ ] Replaying a log rebuilds the same current schedules as before for the same grades and times, including undo, cards added in the same millisecond, and reviews from two merged logs.
- [ ] Due dates, session selection and the due summary behave as before.
- [ ] Capture, note import and grading write events without scheduling state. A grade that replay rejects writes nothing.
- [ ] Backing up and restoring round-trip a log with reviews and undo. A backup containing any of the removed fields is rejected with a format problem naming the event and field.
- [ ] Restore's problem reports still locate a review the scheduler rejects, with the reworded reason.
- [ ] Specs updated in the same pull request: [scheduling](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/scheduling.md), [file formats](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/file-formats.md), [back up data](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/backup-data/behaviour.md) and [restore a backup](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/restore-backup/behaviour.md). The [concurrent grades spec](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/concurrent-grades.md) is deleted or rewritten, because stale snapshots can no longer exist.
- [ ] Glossary updated: **Card** and **Review log** no longer say they hold scheduling state. **Scheduling state** is derived only.

## Out of scope

- A stored rollup or cache of current schedules to avoid full replay. It would be derived data kept outside the log, labelled with its scheduler and log position.
- Cards imported with existing review progress, such as from Anki.
- A policy for replacing the scheduler. Removing stored state leaves nothing in the log tied to one scheduler, which makes that easier.
- Whether two concurrent grades of one card should both be recorded. Without snapshots both apply in time order and history stays consistent. Preventing duplicates is a separate question.

## Glossary

| Term | Change | Definition |
| --- | --- | --- |
| Card | Revised | One thing to test, created from a note. A card references its note and has a card type. Its scheduling state is derived by replay. |
| Review log | Revised | The record of each review: which card, when, and the grade. |
| Scheduling state | Revised | Everything the scheduler calculates for a card (stability, difficulty, due date, lapses). Always derived from the event log, never stored in it. |

## Open questions

- Should #80 (BUG-02) be closed as superseded once this lands? Proposed: yes. Its stale-snapshot problem disappears, and the duplicate-grade question is listed as out of scope here.
