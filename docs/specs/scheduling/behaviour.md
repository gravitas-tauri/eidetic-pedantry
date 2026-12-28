# Scheduling reviews

Status: current. [Implementation](implementation.md).

## Purpose

A learner wants the next review to reflect their answers across sessions and restored backups, and to keep studying when the device clock moves back.

## Grade a new card

- I save *bonjour · hello* at noon. Its cards are available from the recorded addition time.
- In [Study](../study-session/behaviour.md) I reveal the meaning and choose Good at 12:01. That card is due again at 12:11.
- If saving fails, the answer stays visible and focus stays on my grade. I can retry or end without recording that attempt.

## When the clock moves back

- I add *merci* at 11:30 and *bonjour* at noon. After a clock correction I grade both new cards Good at 11:06. Both reviews keep that time and both cards are due at 11:16.
- If this card already has a later review, I see “Your device clock is earlier than this card's last review. Nothing was saved. Check the clock, then try again.”
- The answer stays visible with focus on my grade. I can fix the clock and retry or end the session.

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

## Acceptance examples

- The first Good at 12:01 makes the card due at 12:11.
- Rejected grade leaves history unchanged and the answer visible.
- Two merged reviews apply in order. Undoing the first leaves only the second active.
- With the clock at 11:06 and a different card added at 12:00, a grade is saved with the time 11:06.
- With the clock at 11:06 and this card added at 11:30, a grade is saved with the time 11:06 and history can be read again.
- With this card's last review at 12:00 and the clock at 11:06, nothing is saved, the clock message appears and focus stays on the chosen grade. After the clock reaches 12:00, the same grade is saved once.
- A review at 09:00 saved after a card added at 12:00 combines with another device's 10:00 review. Merging in either order gives the same schedule as grading at 09:00 then 10:00.
- Histories and backups whose reviews were saved at their actual time give the same schedule.
