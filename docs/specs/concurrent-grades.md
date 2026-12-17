# Concurrent grades leave outdated history

Status: proposed, not implemented. Applies to `gradeCard` on `feature/47-uc-22-review-a-card` at `b9b9c35`.

Parent spec: [scheduling](scheduling.md). Related: [clock changes](clock-changes.md).

## Problem

`gradeCard` calculates `stateBefore` and `stateAfter` before it writes. The append replays the log but does not compare them with it. Reproduced by grading one new card Good and Again at once: both events record repetitions going from 0 to 1, while the rebuilt card has 2. The current schedule is right; the history is wrong.

## Required behaviour

- A review is written only if the card's stored state still equals its `stateBefore`.
- Otherwise nothing is written and the person can retry.
- A retry reads the log again and calculates from the new state, with a new event ID and the current time.

## Design

Add `appendReview(event)` to `Storage`. Inside one `readwrite` transaction it reads the log, replays it, and compares the card's state with `review.stateBefore` by canonical JSON. A mismatch, or a missing card, throws `StaleReviewError`. Otherwise it validates and adds the event. The memory adapter follows the same contract.

The check must be inside the transaction. A second read in `gradeCard` would leave the same gap.

The review screen already keeps the card and allows another try after a failed save. Show a specific message for this case, such as "This card was just reviewed in another window", and offer Skip as well as retry. Retrying records a second review of the card.

## Limits

- A window with an old queue that grades after the other has finished passes the check. Its history is consistent, but the card is reviewed twice.
- Merged logs and undo can still leave old snapshots. These record what was calculated at the time and are not checked on replay.

## Acceptance tests

- Two concurrent grades of one card: one succeeds, one gets `StaleReviewError`, one event is stored.
- The retry's `stateBefore` equals the first review's `stateAfter`.
- Concurrent grades of different cards both succeed.
- The same holds across two IndexedDB connections.