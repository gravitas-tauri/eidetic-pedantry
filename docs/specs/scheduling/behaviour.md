# Scheduling reviews

Status: current. Issues: [#89](https://github.com/gravitas-tauri/eidetic-pedantry/issues/89), [#79](https://github.com/gravitas-tauri/eidetic-pedantry/issues/79). Design: [implementation](implementation.md).

## Purpose

A learner wants the next review to reflect their answers across sessions and restored backups, and to keep studying when the device clock moves back.

## Where it fits

```mermaid
flowchart TD
  J1s1[J1.1 Add a note] --> J1s3[J1.3 Grade the card]
  J1s3 --> J1s4[J1.4 Save and continue]
  J1s4 --> Study[End session and return to Study]
  J1s4 -->|Cannot save| E1[E1 Keep answer visible]
  E1 -->|Retry| J1s3
  E1 --> Study
  J1s4 -->|Clock is before this card's last review| E2[E2 Check the clock]
  E2 -->|Retry| J1s3
  E2 --> Study
  J2s1[J2.1 Start a session with an earlier clock] --> J2s2[J2.2 Grade both cards] --> J2s3[J2.3 Save with the actual time] --> Study
  J2s3 -->|Cannot save| E1
  J2s3 -->|Clock is before this card's last review| E2
```

## Journey J1: Schedule a review

**Who and when.** A learner adds one French note at noon.

**Start.** Capture.

1. **Person** saves “bonjour” and “hello”.
2. **App** records the note and card. The card is due at its recorded addition time.
3. **Person** starts a session, reveals the answer and grades it “Good” at 12:01.
4. **App** validates and saves the review, calculates the next due time of 12:11 and continues the session.

**End.** The next due count includes the card from 12:11.

**Paths that leave this journey:** E1, E2 (step 4).

## Journey J2: Keep studying after the clock moves back

**Who and when.** A learner adds “merci” at 11:30 and “bonjour” at 12:00. The device clock then corrects itself by an hour. Both cards are new.

**Start.** Study, with the clock showing 11:05.

1. **Person** starts a session with both cards.
2. **Person** reveals each answer and grades both “Good” at 11:06.
3. **App** saves both reviews with the time 11:06 and calculates the next due time of 11:16 for each.

**End.** Both reviews are in history with their actual time, although both cards were added at a later clock time. The cards are due from 11:16.

**Paths that leave this journey:** E1, E2 (step 3).

## Exception paths

### E1: Grade cannot be saved

- **Branches from:** J1.4, J2.3. **When:** Replay rejects the review or storage fails.
- **Path:**
  1. **App** keeps the answer visible, shows “Could not save your review. Please try again.” and leaves focus on the chosen grade.
- **Ends:** J1.3 or J2.2 on retry, or session end. No review is appended.

### E2: The clock is before this card's last review

- **Branches from:** J1.4, J2.3. **When:** This card's latest active review has a later time than the device clock.
- **Path:**
  1. **App** keeps the answer visible, shows “Your device clock is earlier than this card's last review. Nothing was saved. Check the clock, then try again.” and leaves focus on the chosen grade.
  2. **Person** corrects the clock and chooses a grade, or selects “End session”.
- **Ends:** J1.3 or J2.2 on retry, or session end. No review is appended. Other cards can still be graded in a new session.

## Reference

Capture and import record card identity, note, deck and type. Reviews record the card, grade, time and optional elapsed time. Replay derives each schedule from the card addition time and applies active reviews in order of their actual review time, breaking ties by event ID. Undo skips the targeted review and recalculates later ones. Both grades from concurrent sessions count when both are saved.

A review always records the device clock's reading. Changes to other cards and notes never block a grade, whatever their time. A review at exactly the same time as the card's last one is accepted.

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

- **No scheduling state in history or backups.** The current scheduler can rebuild a consistent schedule after undo or merge.
- **The actual time is kept, even when it looks wrong.** The app cannot tell which clock reading was right. Moving a review's time to fit history would change its interval and daily counts.
- **A grade before the card's own last review is refused.** The time since that review would be negative, so no interval can be calculated. Waiting or correcting the clock resolves it. Recording a made-up time was rejected.
- **Reviews apply in order of actual time.** Two devices can hold reviews of one card whose saved positions disagree with their times. Applying them by actual time lets the devices' histories combine.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | The first Good at 12:01 makes the card due at 12:11. |
| 2 | E1 | Rejected grade leaves history unchanged and the answer visible. |
| 3 | J1 after restore | Two merged reviews apply in order. Undoing the first leaves only the second active. |
| 4 | J2 with another card | With the clock at 11:06 and a different card added at 12:00, a grade is saved with the time 11:06. |
| 5 | J2 with the card itself | With the clock at 11:06 and this card added at 11:30, a grade is saved with the time 11:06 and history can be read again. |
| 6 | E2 | With this card's last review at 12:00 and the clock at 11:06, nothing is saved, the clock message appears and focus stays on the chosen grade. After the clock reaches 12:00, the same grade is saved once. |
| 7 | J2 after restore | A review at 09:00 saved after a card added at 12:00 combines with another device's 10:00 review. Merging in either order gives the same schedule as grading at 09:00 then 10:00. |
| 8 | Existing history | Histories and backups whose reviews were saved at their actual time give the same schedule. |
