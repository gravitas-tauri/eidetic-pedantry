---
id: UC-45
title: Name every new deck
labels: usecase, capture, organize, data
phase: 3
---

Adding or importing notes without creating a deck first puts them in a deck called Default. Its name says nothing about its languages or topic, and it cannot be renamed. Every device also gives Default the same internal ID. If two devices start it with different languages, sync treats them as one deck with two language pairs and stops.

## Relevant specs

- [Managing decks](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/managing-decks/behaviour.md)
- [Add a note](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/note-editing/behaviour.md#my-first-note)
- [Import notes, languages](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/note-importing/behaviour.md#languages)
- [Restore a backup](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/restore-backup/behaviour.md)

## Behaviour

- Every new deck needs a name, including one created while adding or importing the first notes. The app no longer creates Default.
- Every new deck gets its own internal ID.
- Existing Default decks, and backups that contain one, keep their notes, cards and reviews.
- An existing Default deck can be renamed, and deleted when empty, like any other deck. It keeps its internal ID so its history still works.
- “Default” is no longer a reserved name. The ordinary rule against duplicate names still applies.

## Examples

- [ ] With no decks, add a note from Library. I must enter a deck name and choose its languages before saving.
- [ ] With no decks, import a file. I must enter a deck name before confirming.
- [ ] Create a first deck on each of two devices. The decks have different internal IDs.
- [ ] Open the app with an existing Default deck, or restore a backup containing one. Its notes, cards and reviews are intact.
- [ ] Rename an existing Default deck to Travel, back up and restore. It is still called Travel and its notes, cards and reviews are intact.
- [ ] Delete an empty Default deck. It stays deleted after reopening. A Default deck with notes cannot be deleted.
- [ ] Name a new deck “Default” when no other deck has that name. It is accepted. A second one is refused.

## Out of scope

- Decks that clash when devices sync. BUG-17 covers these.
