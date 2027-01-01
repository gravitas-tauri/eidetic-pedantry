---
id: BUG-15
title: Let sync recover when devices delete and change the same note
labels: bug, data
phase: 3
---

Ordinary offline work involving a deleted note can produce histories that never combine. Sync would stop on every later exchange, with no action that clears the problem. Sync is not available to users yet, so this needs settling before conflict resolution is built.

- Both devices delete the same note. Replay rejects the second deletion.
- One device deletes a note and the other later reviews one of its cards. Replay rejects the review.
- One device deletes a note and the other edits it. Both versions are reported, but replay rejects any resolution that follows the deletion, whether it is an edit or another deletion.

Restoring a backup uses the same replay rules, so it can refuse these combinations too.

## Relevant specs

- [Syncing data, R3](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/syncing-data/behaviour.md)
- [Event log, decks and notes](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/event-log/implementation.md)
- [Restore a backup](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/restore-backup/behaviour.md)

## Open questions

- Should two deletions of one note count as agreement?
- When a review follows a deletion made elsewhere, does the note stay deleted with the review kept in history?
- When a deletion competes with an edit, can the person keep either one, and how is that choice recorded?

## Out of scope

- Restoring a note deleted on a single device.
