---
id: BUG-11
title: Keep browser bookmarks for note editing distinct from deck pages
labels: bug, ui
---

Low priority. A learner reopening a browser bookmark for a restored note whose ID is `decks` can land on a deck page. The deck route introduced in #170 shares an address with this note’s editor.

## Reproduce

1. In a browser, restore a synthetic backup containing a note with ID `decks`.
2. Open that note from Library and bookmark the editor at `#/library/decks/edit`.
3. Reopen the bookmark in a new tab.

**Expected.** The editor opens for the same note.

**Actual.** Vue Router resolves the address to the deck with ID `edit`. If that deck is missing, the learner sees the unavailable deck message.

## Acceptance

- [ ] Opening the note editor from a bookmark and reloading the page both retain the intended note.
- [ ] A deck with ID `edit` remains independently addressable, even when both records exist.
- [ ] Existing records and review history remain unchanged.

## Relevant specs

- [Navigation and bookmarks](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/app-navigation/behaviour.md)
- [Router and direct links](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/app-navigation/implementation.md)
- [Managing decks](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/managing-decks/behaviour.md)
- [Editing notes](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/note-editing/behaviour.md)
