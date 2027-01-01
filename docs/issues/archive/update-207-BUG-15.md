---
update: #207
base: 52553ca6ed8b267358dd8319f1d00040041fc482efaffd03dc9a57ea2026e70c
title: Let sync recover when devices delete and change the same note
labels: bug, data
phase: 3
depends-on: 
---

Ordinary offline work involving a deleted note can produce histories that never combine. Sync would stop on every later exchange, with no action that clears the problem. Sync is not available to users yet. Fix this before it is released for personal data.

- Both devices delete the same note. Replay rejects the second deletion.
- One device deletes a note and the other later reviews one of its cards. Replay rejects the review.
- One device deletes a note and the other edits it. Sync names the note and stops without offering a choice, because replay rejects anything that follows the deletion.

Restoring a backup uses the same replay rules, so it can refuse these combinations too.

## Relevant specs

- [Syncing data, R3](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/syncing-data/behaviour.md)
- [Event log, decks and notes](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/event-log/implementation.md)
- [Restore a backup](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/restore-backup/behaviour.md)

## Behaviour

- Two deletions of the same note count as agreement. The note stays deleted and nobody is asked.
- If one device deletes a note and another reviews one of its cards, the note stays deleted. The review stays in history.
- If one device deletes a note and another edits it, the person chooses between the edited note and the deletion. Sync asks in the existing form for conflicts in Settings. Cancelling writes nothing.
- Keeping the edited note also brings back its cards, schedules and earlier reviews, as if it had not been deleted.
- A choice is recorded once. Every device then reaches the same result without asking again.
- Restoring a backup accepts the first two cases. It still refuses a deletion that competes with an edit, because it has no form for choosing between note versions. It explains why and restores nothing.
- No events are removed from history.

## Examples

- [ ] Both devices delete a note offline, then sync. Both finish without a question and the note is gone.
- [ ] The phone deletes a note and the laptop reviews its card, in either order. Both devices sync, the note is gone and the review is still in history.
- [ ] The phone deletes a note and the laptop changes its meaning. Keeping the edit brings the note back on both devices with its cards, schedules and reviews. Keeping the deletion removes it from both. Neither device asks again.
- [ ] Cancel that choice. Neither side changes and the question is still available in Settings.
- [ ] Restore a backup that reviews a card of a note deleted on this device. It restores, the note stays deleted and the review is kept.
- [ ] Restore a backup that edits a note deleted on this device. Nothing is restored and the explanation names the conflict.

## Out of scope

- Restoring a note deleted on a single device.
- Conflicts between decks, such as deleting a deck that another device still uses.

