---
id: BUG-02
title: Prevent stale review history from concurrent grades
labels: bug, study, data
phase: 0
---

Concurrent grades of the same card can save outdated before-and-after scheduling snapshots even though replay produces the correct current schedule. Fix the behaviour from #47; see the proposed [concurrent-grades spec](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/concurrent-grades.md).

## Behaviour

- Write a review only if the card's current scheduling state still equals its `stateBefore`; if the card is missing or the state differs, write nothing and report `StaleReviewError`.
- Perform the log read, replay, canonical JSON state comparison, validation and append within one IndexedDB readwrite transaction. Give the memory storage adapter the same contract.
- Keep the card revealed after a stale save, explain that it may have been reviewed in another window, and offer retry and Skip. A retry rereads the log and calculates a new review with a new event ID and current time; it records another review if successful.
- Preserve append-only history. A grade from an old queue can still succeed after another review has finished, and snapshots affected by merged logs or undo are not revalidated on replay.

## Acceptance criteria

- [ ] Two concurrent grades of the same card yield one saved review and one `StaleReviewError`; retry uses the first review's `stateAfter` as its `stateBefore`.
- [ ] Concurrent grades of different cards both succeed, including across two IndexedDB connections.
- [ ] The same-card concurrency check also holds across two IndexedDB connections.
- [ ] A stale or missing card writes nothing; the review screen provides an understandable message, retry and Skip.
- [ ] Retry uses a new event ID and current time, and saved history remains intact.

## Out of scope

- Preventing all duplicate reviews from old queues.
- Recomputing historical snapshots after merge or undo; general sync conflict resolution.
- Clock-change handling is covered by BUG-01.