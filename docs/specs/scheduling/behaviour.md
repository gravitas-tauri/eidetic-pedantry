# Scheduling reviews

Status: current. Issues: [#89](https://github.com/gravitas-tauri/eidetic-pedantry/issues/89). Design: [implementation](implementation.md).

## Purpose

A learner wants the next review to reflect their answers across sessions and restored backups.

## Where it fits

```mermaid
flowchart TD
  J1s1[J1.1 Add a note] --> J1s3[J1.3 Grade the card]
  J1s3 --> J1s4[J1.4 Save and continue]
  J1s4 --> Study[End session and return to Study]
  J1s4 -->|Cannot save| E1[E1 Keep answer visible]
  E1 -->|Retry| J1s3
  E1 --> Study
```

## Journey J1: Schedule a review

**Who and when.** A learner adds one French note at noon.

**Start.** Capture.

1. **Person** saves “bonjour” and “hello”.
2. **App** records the note and card. The card is due at its recorded addition time.
3. **Person** starts a session, reveals the answer and grades it “Good” at 12:01.
4. **App** validates and saves the review, calculates the next due time of 12:11 and continues the session.

**End.** The next due count includes the card from 12:11.

**Paths that leave this journey:** E1 (step 4).

## Exception paths

### E1: Grade cannot be saved

- **Branches from:** J1.4. **When:** The clock precedes stored history, replay rejects the review or storage fails.
- **Path:**
  1. **App** keeps the answer visible and shows “Could not save your review. Please try again.”
- **Ends:** J1.3 on retry or session end. No review is appended.

## Reference

Capture and import record card identity, note, deck and type. Reviews record the card, grade, time and optional elapsed time. Replay derives each schedule from the card addition time and applies active reviews in timestamp order, breaking ties by event ID. Undo skips the targeted review and recalculates later ones. Both grades from concurrent sessions count when both are saved.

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

## Decisions

Keeping scheduling state out of history and backups lets the current scheduler rebuild a consistent schedule after undo or merge.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | The first Good at 12:01 makes the card due at 12:11. |
| 2 | E1 | Rejected grade leaves history unchanged and the answer visible. |
| 3 | J1 after restore | Two merged reviews apply in order. Undoing the first leaves only the second active. |
