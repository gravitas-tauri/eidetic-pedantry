---
update: #79
base: 57b0a987f9111bc287d6607a759b2561a1f265a1c2d4dfaa1a2666074301addc
title: Allow valid grades after clock changes
labels: bug, data, study
phase: 1
depends-on: FD-28
---

A device clock moving backwards can prevent valid reviews because an unrelated later event blocks every grade. Fix the behaviour from #47; see the proposed [clock-changes spec](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/clock-changes.md).

## Behaviour

- Events for other cards do not block a grade. Store the actual review time in `review.timestamp` for scheduling and daily counts.
- Reject a grade if this card's last review is later than the current time, write nothing, and ask the person to check the device clock.
- Preserve event dependencies when the clock has moved backwards: set `event.timestamp` to the later of now and one millisecond after the latest event this card depends on (its note added, card added and earlier reviews).
- Validate `review.timestamp <= event.timestamp`; check references in event order, then apply each card's active reviews by review timestamp and ID. Preserve append-only history and deterministic replay.
- Coordinate the ordering-time calculation with the atomic stale-review check described in the [concurrent-grades spec](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/concurrent-grades.md).

## Acceptance criteria

- [ ] A later event on another card does not block grading, and the actual review time is stored.
- [ ] Grading succeeds when this card's creation event is later than now, and the resulting log replays.
- [ ] A future last review on the same card rejects the grade, writes nothing and explains the clock problem.
- [ ] Merging the same logs in either order produces the same schedule; existing backups replay to the same state.
- [ ] The chosen compatibility approach protects existing data and handles older cached app windows before release.

## Out of scope

- Atomic stale-review detection and retry handling are covered by BUG-02.
- General conflict resolution for sync and merged logs.

## Open questions

- Older app versions reject logs whose event and review timestamps differ. Is a schema version change needed, and how should a cached older app in another window be handled before release?

