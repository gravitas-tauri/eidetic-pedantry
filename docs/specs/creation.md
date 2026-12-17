# Clock changes block valid grades

Status: proposed, not implemented. Applies to `gradeCard` on `feature/47-uc-22-review-a-card` at `b9b9c35`.

Parent spec: [scheduling](scheduling.md). Related: [concurrent grades](concurrent-grades.md).

## Problem

`gradeCard` rejects a review if the last event in the whole log is later than now. `addNote` avoids this by moving its timestamp past that event. After the clock moves back, due cards enter sessions but every grade fails until the clock catches up. Reproduced with an unrelated card.

## Required behaviour

- Events for other cards never block a grade.
- `review.timestamp` is always the actual time.
- A grade is still rejected if this card's own last review is later than now. The message should say to check the device clock.

## Design

Removing the check is not enough: a review can depend on a `cardAdded` event stamped later than now, and would then sort before its card. Separate the two times:

- `event.timestamp` is the ordering time: the later of now and 1 ms after the latest event this card depends on (its note added, the card added, its earlier reviews).
- `review.timestamp` is the actual time, used for FSRS and daily counts.

Changes needed:

1. The reducer requires `review.timestamp <= event.timestamp` instead of equality.
2. The reducer applies each card's active reviews in order of `review.timestamp`, then ID, after checking references in event order. Without this, merged logs could apply a card's reviews out of real order and fail.
3. `gradeCard` replaces the whole-log check with the dependency calculation.
4. Combined with [the concurrent-grade check](concurrent-grades.md), the ordering time is chosen from the log read in `gradeCard`; a stale state is still rejected on write.

Existing logs stay valid because their two times are equal. Older app versions will reject a log where they differ, so decide whether this needs a schema version change before release, including for a cached app still open in another window.

## Acceptance tests

- With a later event on another card, grading succeeds and stores the actual time.
- With the card's `cardAdded` later than now, grading succeeds and the log replays.
- With this card's last review later than now, grading fails and writes nothing.
- Merging the same two logs in either order gives the same schedule.
- Existing backups replay to the same state.