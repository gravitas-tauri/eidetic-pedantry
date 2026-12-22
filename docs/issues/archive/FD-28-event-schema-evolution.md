---
id: FD-28
title: Evolve event and backup schemas while preserving existing history
labels: foundation, data
depends-on: FD-27
---

Make the merge conventions in FD-27 usable with existing local data and backups. Extend the event and backup formats from #12, #16, #19, #56 and #57 without rewriting historical events or reintroducing scheduling state (#89).

## Behaviour

- Version the event envelope and JSON backup separately. Read version 1 backups and allow old and new events in the new backup. Keep strict validation for each supported version. Reject unsupported versions before writing.
- Preserve original version 1 events, including IDs, timestamps and payloads. Normalise in memory for replay. Use explicit references where reliable. Treat missing reported times and ancestry as unknown. Never infer that a later timestamp proves a change incorporated an earlier one.
- For new events retain ID, type, payload and ordering timestamp. Represent reported time and direct parent IDs explicitly. Reuse an existing reported time where possible. Validate references, ordering and consistency before accepting the history.
- Provide a versioned place for separate settings history and decisions. Retain the ability to read plain settings. The interpretation of legacy settings belongs to #91.
- Protect existing data during upgrade, including when a cached older window is open. Prevent incompatible writes and explain how to reopen the app. A failed upgrade or restore must leave the previous data recoverable.

## Acceptance criteria

- [ ] Existing backups replay to the same notes, cards, schedules, decks and links, and their settings remain recoverable.
- [ ] A new change can depend on a version 1 event. Round-tripping mixed history and merging the original backup again creates neither a duplicate nor a false ID conflict.
- [ ] Tests distinguish unknown legacy ancestry from a known root. Invalid references, cycles, unsupported versions and incompatible writes cannot silently change stored data.
- [ ] Verify upgrade, failure recovery and a cached older client against persistent storage. Document which versions can read and write each format.
- [ ] The format supports a review with reported time earlier than ordering time (#79) and separate settings history (#91). Neither consumer depends on the other.

## Out of scope

- Changing grading behaviour, implementing settings reconciliation, guessing historical clock corrections, or introducing a sync service.

## Open questions

- Should reported time use a common field on every new event or reuse payload fields such as `review.timestamp` where available?
- Which storage upgrade mechanism safely excludes incompatible older writers?
