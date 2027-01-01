---
id: BUG-17
title: Let sync recover when devices change decks independently
labels: bug, data
phase: 3
depends-on: UC-45
---

Ordinary offline work with decks can produce histories that never combine. Sync would stop on every later exchange, with no action that clears the problem. Sync is not available to users yet. Fix this before it is released for personal data.

These combinations stop sync:

- Both devices create a deck with the same name, or one renames a deck to a name the other has just used.
- One device deletes an empty deck while the other adds a note to it.
- One device deletes an empty deck and the other renames it later.
- Both devices delete the same deck.
- Each device already has a Default deck with different languages. Default has the same internal ID everywhere, so sync sees one deck with two pairs of languages. UC-45 stops new decks from causing this, but existing decks and backups still can.

A related case loses a change without saying so. If one device renames a deck and the other later changes its card types, the rename is undone.

Restoring a backup uses the same replay rules, so it can refuse these combinations too.

## Relevant specs

- [Syncing data, R3](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/syncing-data/behaviour.md)
- [Managing decks](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/managing-decks/behaviour.md)
- [Event log, decks and notes](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/event-log/implementation.md)
- [Restore a backup](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/restore-backup/behaviour.md)

## Behaviour

Nobody is asked to settle these differences. Every device reaches the same result.

- **Same name.** Keep both decks, whether their languages match or differ. Add a number to the name of the one created later, such as “Travel 2”. The person can rename either.
- **Deleted on one device, used on the other.** The deck stays if it has notes. Otherwise it stays deleted, even if the other device renamed it.
- **Deleted on both devices.** The deletions agree and the deck stays deleted.
- **Existing Default decks with different languages.** Keep both sets of notes, with their cards and reviews. The Default created first keeps its name. The other becomes a separate deck named after its target language.
- **Different details changed.** Keep both changes. If both devices change the same detail, the later change wins.
- **Restoring a backup.** Follow the same rules.

## Examples

- [ ] After each combination above, both devices finish syncing and show the same decks.
- [ ] Every note, card and review from both devices is still there.
- [ ] The phone creates Travel for German → French and the laptop later creates Travel for Italian → English. After both sync, each has Travel and Travel 2 with their own languages and notes.
- [ ] The phone deletes empty Travel and the laptop adds a note to it. After both sync, Travel and its note are on both.
- [ ] The phone deletes empty Travel and the laptop renames it later. After both sync, it is deleted on both.
- [ ] The phone has an older Default for German → French and the laptop has one for Italian → English. After both sync, each has Default and Italian with the right notes, cards and reviews.
- [ ] The phone renames a deck and the laptop later changes its card types. After both sync, both changes are kept.
- [ ] Restore a backup that differs from the device in any of these ways. The result matches what sync would produce.

## Out of scope

- Merging two decks into one.
- Notes that are deleted or changed on different devices.
