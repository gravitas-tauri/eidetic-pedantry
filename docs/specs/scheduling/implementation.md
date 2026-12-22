# Scheduling implementation

Status: current. See [behaviour](behaviour.md).

## Scheduler contract

The [FSRS adapter](../../../src/infra/scheduler/fsrs.ts) uses the established `ts-fsrs` implementation behind the [scheduler interface](../../../src/core/scheduler/index.ts) so replay is deterministic and testable.

The caller supplies UTC timestamps with millisecond precision in ISO format. The adapter returns a fresh scheduler-neutral `SchedulingState` and leaves its input untouched. The state serialises dates as strings. Preserve replay results across library, parameter and format changes or version the adapter and plan a migration. Version 2 events can carry a review time earlier than the ordering time. Replay passes the review time to the scheduler. See the [clock proposal](clock-changes.md) for grading and per-card ordering.

## What is stored against what

| Data | Stored in | Notes |
| --- | --- | --- |
| Note content | `noteAdded`, `noteEdited` | Whole note each time |
| Card record and addition time | `cardAdded` | Replay calls scheduler.initialState with the event timestamp |
| Grade and review time | `cardReviewed` | These drive the schedule |
| Undo | `reviewUndone` | Points at a review event ID; nothing emits it yet |
| Current schedule and due date | Not stored | Rebuilt by replay |
| Session queue, daily usage | Not stored | Queue is in memory; usage is recounted |

The scheduling state (`fsrs-6/v1`) holds due date, stability, difficulty, elapsed and scheduled days, learning steps, repetitions, lapses, FSRS state and last review time.

## When calculations happen

| Moment | Full replays | What is calculated |
| --- | --- | --- |
| Study page load | 1 | Due count |
| Add note page load | 1 | Deck languages |
| Library page load | 1 | Notes, language pairs and card counts |
| Edit note page load | 1 | The note, its languages and its card count |
| Every 60 s, and on returning to the tab | 1 | Due count |
| Stats page load, and on returning to it | 1 | Retention, maturity and forecast |
| Adding a note | 2 | Validation and initial state |
| Starting a session | 1 | Queue, notes and decks from the same snapshot |
| Grading a card | 2, then 1 to refresh the count | Card lookup and validation on append |
| Merging | None | The merge itself calculates no schedule |
| Checking a backup to restore | 3 | The backup alone; this device's notes; the combined log |
| Restoring a backup | 1 | The combined log again, inside the write, after merging and sorting it |

Nothing is precomputed or scheduled in the background. A due date is fixed at review time, and "due" is a comparison made when something reads it.

## What a review does

The scheduler takes a state, a grade (Again, Hard, Good, Easy) and the actual review time, and returns a new state. It uses `ts-fsrs` 5.4.2 with default parameters and fuzz off, so the same input always gives the same result. It rejects a time earlier than the card's last review.

`gradeCard` then:

1. Reads and replays the log to get the card's current state.
2. Takes the current time and rejects it if any stored event is later.
3. Submits the review to storage. Append replays the combined log before writing (J1.4, E1).

## Cost of replaying everything

Each replay sorts the log and processes each event. Memory grows with log length. At 60 events a day the log grows by about 22,000 events a year.

Options, cheapest first:

1. Replay once per action and pass the result along.
2. Keep the rebuilt state in memory and apply only new events, with a full replay when events arrive out of order.
3. Persist a derived cache of cards with a log position, rebuildable at any time.

## How logs are merged

`mergeEvents(a, b)` combines both logs, keeps one copy of identical events, and rejects the merge if one ID has two different contents. It sorts by timestamp, then ID. It checks explicit parents. Replay checks references to notes, decks, cards and reviews.

Restore validates the merged log and writes missing events atomically.

A successful union can still fail to replay:

| Situation | Result today |
| --- | --- |
| The same deck ID has different language pairs on two devices | Restore rejects the conflict before writing |
| One device deleted a note; another reviewed its card later | Rejected: invalid card review |
| Both deleted the same note, or one edited it after the other deleted it | Rejected: note does not exist |
| Both reviewed the same card | Both apply in time order then ID order |
| Both edited the same note | The later timestamp wins silently |

Clock differences between devices can affect merge order.

## Local development

See [local storage](../local-storage/implementation.md) for the database upgrade and [file formats](../file-formats/implementation.md) for version compatibility. Both backup versions reject persisted scheduling fields.

## Verification

Test J1 through capture, batch import, grading, due counts and selection. Compare replay with direct scheduler calls for tied additions, merged reviews and undo. Test E1 with a rejecting scheduler and verify storage is unchanged. Keep the glossary, file formats and backup and restore specs aligned.
