---
id: FD-27
title: Define common conventions for merging append-only logs
labels: foundation, data
---

Extend the event log merge rules from #18 so that two devices can combine offline changes without losing history or treating a clock reading as evidence that one change supersedes another. Provide a small, tested domain implementation shared by the event log and settings history.

## Behaviour

- Keep the logs separate. Within each log, take the union by immutable entry ID. Accept identical copies once. Reject conflicting content under one ID without changing either input. Preserve distinct IDs even when times and values match.
- Preserve reported times. Allow tied timestamps. Use ordering time then ID for deterministic replay, with parents before children. For new dependent entries use the later of the device time and one millisecond after the latest direct dependency. Fail safely if the time cannot advance. An unrelated future entry must have no effect.
- Track which earlier changes a new change incorporates. Compare branches for the same object or setting. Distinguish prerequisites such as card creation from changes superseded by an edit. Unknown ancestry stays unknown.
- A resolution references every branch it reconciles. A later change on just one branch leaves the other branch outstanding. Keep decisions and prompts outside the union operation.
- Document how notes, decks, lexeme links, cards, reviews, undo and settings use these rules. Preserve independent reviews and derive scheduling state by replay. Leave choices about conflicting values to each feature.

## Terms

- **Reported time** is the originating device's clock reading.
- **Ordering time** determines replay order together with the ID.
- **Parent** means a direct predecessor incorporated by a change. A **head** is a change with no successor in that history.

## Acceptance criteria

- [ ] Tests show that union is commutative, associative and idempotent and preserves the behaviour of #18 for existing valid logs.
- [ ] Two offline edits at X retain both IDs and times in either merge order. A third edit on one branch leaves two heads. A decision covering both leaves one, even after reimporting either branch.
- [ ] Tests cover independent equal values, an unrelated future entry, a future parent, time overflow, invalid ancestry and conflicting content under one ID.
- [ ] The shared rules and their limits are documented. Merge requires neither a server nor an authoritative copy.

## Out of scope

- Persisted format changes (FD-28), grading (#79), settings decisions (#91), feature-specific conflict screens and sync transport (#25).
