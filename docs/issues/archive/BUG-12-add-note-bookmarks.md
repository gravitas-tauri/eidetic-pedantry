---
id: BUG-12
title: Refresh the destination when switching Add note bookmarks
labels: bug, ui
---

Low priority. Switching between Add note bookmarks in the same browser tab can leave a learner looking at the previous deck. The form reads the starting deck only when mounted.

## Reproduce

1. Use synthetic decks with IDs `travel` and `default`.
2. Open `#/library/add?fromDeck=travel` in a browser.
3. Without reloading, change only the hash to `#/library/add?fromDeck=default`.

**Expected.** Default is selected and Cancel returns to Default.

**Actual.** Travel remains selected and Cancel returns to Travel. Starting from a missing deck can also leave the unavailable message visible after switching to a valid bookmark.

## Acceptance

- [ ] Switching between bookmarks updates the selection and return destination together.
- [ ] Switching from a missing deck to a current deck opens the form.
- [ ] Protect unsaved drafts and pending saves when changing the origin.

## Relevant specs

- [Navigation and draft safeguards](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/app-navigation/behaviour.md)
- [Return routes](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/app-navigation/implementation.md)
- [Adding a note](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/note-editing/behaviour.md)
- [Decks](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/managing-decks/behaviour.md)
