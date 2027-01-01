---
id: BUG-18
title: Restore the address after staying on an unsaved note
labels: bug, ui
---

Low priority, browser navigation only. If someone reached Add note by editing the address, pressing browser Back and choosing to keep their draft can leave the address bar showing another page. The draft and selected deck stay correct, but a reload or bookmark would use the wrong address.

## Reproduce

1. In a browser tab, open a synthetic deck at `#/library/decks/travel`.
2. Change only the hash to `#/library/add?fromDeck=travel`.
3. Enter a draft, press browser Back and choose to stay.

**Expected.** The address remains `#/library/add?fromDeck=travel`.

**Actual.** The form and draft remain, but the address shows an earlier entry such as `#/library/decks`. Opening Add note through the app's own links restores the address correctly.

## Relevant specs

- [Going back and draft safeguards](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/app-navigation/behaviour.md#going-back)

## Examples

- [ ] After choosing to stay, the address matches the open form.
- [ ] The draft, selected deck and return destination are unchanged.
