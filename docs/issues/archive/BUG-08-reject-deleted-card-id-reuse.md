---
id: BUG-08
title: Reject reuse of a deleted card’s ID during backup restore
labels: bug
---

A restored card can inherit another card’s review history or suspension if both use the same ID. Protect the learner’s progress by detecting this collision before restore writes anything.

## How to reproduce

1. Create note A with card C, review C, then delete A.
2. In a synthetic backup, add note B and a second `cardAdded` event for B using card ID C. Give every event a distinct ID and order the second addition after the deletion.
3. Preview the backup on an empty device.

The [event reducer](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/src/core/events/index.ts) removes C from the active cards when A is deleted. The later addition checks only active IDs, so replay accepts C again even though earlier reviews still reference it. This affects the restore and merge behaviour from #57 and #18 following note deletion in #28.

## Relevant specs

- [Restore failure journeys](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/restore-backup/behaviour.md) and [merge validation](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/restore-backup/implementation.md)
- [Note deletion](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/note-editing/behaviour.md) and [scheduling](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/scheduling/behaviour.md)
- [Backup formats](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/file-formats/behaviour.md) and [local storage transactions](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/local-storage/implementation.md)

## Behaviour

A card ID belongs to one card throughout the retained history. Reject a second creation with that ID even if the original note was deleted. Check both the backup alone and the combined history. Preserve the existing handling of identical events shared by the backup and device.

## Acceptance criteria

- [ ] The example above fails during preview. Identify the second card addition and explain that the ID was already used in the backup.
- [ ] Keep A’s creation, review and deletion on the device. Supply an independently valid backup containing only B and its later card creation, plus any required deck events. Identify the collision in the combined history.
- [ ] In both cases, leave device events, settings, saved lexemes and review history unchanged. Never silently discard events or reassign IDs.
- [ ] Repeat with a fresh card ID for B. Restore succeeds, B starts with its own schedule and no inherited reviews or suspension, and A’s reviews remain in history.
- [ ] Restoring the same valid backup again adds no duplicate events and reports no ID collision.
- [ ] Cover both failure paths and the valid cases with automated regression tests using synthetic data.

## Open questions

- How should a device that already accepted reused IDs open its existing history and allow recovery? Resolve this before tightening shared replay on startup so learners retain access to their data.

## Out of scope

- Automatically rewriting existing histories, purging reviews or changing how notes are deleted.
