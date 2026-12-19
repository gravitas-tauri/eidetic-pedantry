# Create, schedule, review, reschedule

Status: describes current behaviour. Updated 17 December 2026 against `main` at `5dcaaa9`.

See also the proposed fixes for [concurrent grades](concurrent-grades.md) and [clock changes](clock-changes.md).

## What is stored against what

| Data | Stored in | Notes |
| --- | --- | --- |
| Note content | `noteAdded`, `noteEdited` | Whole note each time |
| Initial card schedule | `cardAdded` | Starting point for every replay |
| Grade and review time | `cardReviewed` | These drive the schedule |
| `stateBefore`, `stateAfter` | `cardReviewed` | History only; replay ignores them |
| Undo | `reviewUndone` | Points at a review event ID; nothing emits it yet |
| Current schedule and due date | Not stored | Rebuilt by replay |
| Session queue, daily usage | Not stored | Queue is in memory; usage is recounted |

The scheduling state (`fsrs-6/v1`) holds due date, stability, difficulty, elapsed and scheduled days, learning steps, repetitions, lapses, FSRS state and last review time.

## When calculations happen

| Moment | Full replays | What is calculated |
| --- | --- | --- |
| Home page load | 2 | Deck language; due count |
| Every 60 s, and on returning to the tab | 1 | Due count |
| Adding a note | 2, then 1 to refresh the count | Validation and initial state |
| Starting a session | 2 | Queue; then notes for display |
| Grading a card | 2, then 1 to refresh the count | New state; validation on append |
| Merging | None | The merge itself calculates no schedule |
| Checking a backup to restore | 3 | The backup alone; this device's notes; the combined log |
| Restoring a backup | 1 | The combined log again, inside the write, after merging and sorting it |

Nothing is precomputed or scheduled in the background. A due date is fixed at review time, and "due" is a comparison made when something reads it.

## What a review does

The scheduler takes a state, a grade (Again, Hard, Good, Easy) and the actual review time, and returns a new state. It uses `ts-fsrs` 5.4.2 with default parameters and fuzz off, so the same input always gives the same result. It rejects a time earlier than the card's last review.

`gradeCard` then:

1. Reads and replays the log to get the card's current state.
2. Takes the current time and rejects it if any stored event is later.
3. Calculates `stateAfter` from `stateBefore`.
4. Appends one `cardReviewed` event. The append replays the whole log again.

Rescheduling is not a separate process. Replay starts from each card's initial state and applies every active review in order. An undone review is skipped, so later ones are recalculated without it. Their stored snapshots still show the original calculation.

## How history affects the next interval

Each card carries two main values:

- **Stability:** the days until the chance of recall drops to 90%. The next interval is roughly this.
- **Difficulty (1 to 10):** the higher it is, the more slowly stability grows.

A review updates both from their current values, the grade and the time since the last review. Default FSRS parameters are used. Simulated intervals, reviewing on each due date:

| History | Intervals that follow |
| --- | --- |
| New card, all Good | 10 min, 2 d, 11 d, 46 d, 163 d |
| Due after 46 d, Again, then Good | 10 min, 3 d, 8 d, 19 d, 42 d, 86 d |
| Due after 163 d, Again, then Good | 10 min, 5 d, 12 d, 28 d, 59 d, 118 d |

Again is not a full reset. The interval collapses, and earlier strength gives a slightly higher restart. Difficulty rises from 2.1 to 7.4 and falls only very slowly, so later growth is slower. A second Again at the next 5-day review leads to about 1, 3, 4 and 8 days.

## Cost of replaying everything

Every read and write above replays the entire log. Measured in Node 22 on a single-core sandbox with generated data, median of 5 runs:

| Events | Cards | Log size as JSON | One replay | Estimated total per grade |
| --- | --- | --- | --- | --- |
| 1,001 | 100 | 0.6 MB | 34 ms | 0.1 s |
| 5,001 | 500 | 3.1 MB | 85 ms | 0.3 s |
| 20,001 | 2,000 | 12.6 MB | 320 ms | 1.4 s |
| 60,001 | 5,000 | 38.7 MB | 1.06 s | 4.8 s |

The per-grade estimate is three replays, one sort and three log reads, using `structuredClone` time in place of IndexedDB reads. It was not measured in a browser or on a phone, where it is likely to be slower. About two thirds of it is spent before the next card appears.

At an assumed 60 events a day (5 new notes and 50 reviews), the log grows by about 22,000 events, or 14 MB, a year. That reaches roughly a second per grade within the first year. Cost per operation grows linearly with the log, so total work over time grows quadratically.

Options, cheapest first:

1. Replay once per action and pass the result along.
2. Keep the rebuilt state in memory and apply only new events, with a full replay when events arrive out of order.
3. Persist a derived cache of cards with a log position, rebuildable at any time. The [project structure](../PROJECT_STRUCTURE.md) document already anticipates this.

## How logs are merged

`mergeEvents(a, b)` combines both logs, keeps one copy of identical events, and rejects the merge if one ID has two different contents. It sorts by timestamp, then ID. It does not replay or check references.

No import or sync flow uses it to combine two logs yet. The app only calls it to sort and copy one log. A future restore must merge, replay to validate, then write only the events not already stored, in one transaction.

A successful union can still fail to replay:

| Situation | Result today |
| --- | --- |
| Each device created the default deck with a different language | Rejected: default deck language cannot change |
| One device deleted a note; another reviewed its card later | Rejected: invalid card review |
| Both deleted the same note, or one edited it after the other deleted it | Rejected: note does not exist |
| Both reviewed the same card | Both apply in time order; a stored snapshot no longer matches |
| Both edited the same note | The later timestamp wins silently |

These need rules before sync is built ([UC-32, UC-36](../issues/bootstrap/use-cases.md)). Clock differences between devices also affect the order.
