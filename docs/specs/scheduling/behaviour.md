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

- Capture and import record card identity, note, deck and type. Reviews record the card, grade, [**reported time**](../../glossary.md#reported-time) and optional elapsed time.
- Replay uses [**ordering time**](../../glossary.md#ordering-time), then event ID. A review can have a later **ordering time** than its **reported time** so it replays after the card was added.
- Scheduling starts from the card’s addition time and applies its active reviews by **reported time**, breaking ties by event ID. Undo skips the targeted review and recalculates later ones. Both grades from concurrent sessions count when both are saved.
- A new grade is accepted if its **reported time** equals or follows the last active review’s **reported time** for that card. Changes to other cards and notes never block a grade because of their timestamps.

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
- Keeping the **reported time** preserves intervals and daily counts even when replay order differs. It also lets two devices rebuild the same schedule regardless of merge order.
- A grade earlier than the card’s last active review would give a negative interval. Waiting or correcting the clock allows a retry.

## Acceptance examples

- The first Good at 12:01 makes the card due at 12:11.
- Rejected grade leaves history unchanged and the answer visible.
- Two merged reviews apply in order. Undoing the first leaves only the second active.
- With the clock at 11:06 and a different card added at 12:00, a grade is saved with the time 11:06.
- For a card added at 11:30, a first Good at 11:06 keeps 11:06 as its **reported time**. Its **ordering time** follows the card’s addition. Replaying the history gives a due time of 11:16.
- With this card's last review at 12:00 and the clock at 11:06, nothing is saved, the clock message appears and focus stays on the chosen grade. After the clock reaches 12:00, the same grade is saved once.
- A review at 09:00 saved after a card added at 12:00 combines with another device's 10:00 review. Merging in either order gives the same schedule as grading at 09:00 then 10:00.
- When **ordering time** and **reported time** coincide, restoring a backup reproduces the original schedule.
