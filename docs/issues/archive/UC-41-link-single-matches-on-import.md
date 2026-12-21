---
id: UC-41
title: Link single matches on import
labels: usecase, capture
phase: 1
depends-on: UC-14
---

When importing notes, the person can choose to link every word that has exactly one match in the lexicon, instead of confirming each one. Changes behaviour from #30 (UC-05). This covers journey J4 and exception path E12 of the [linking spec](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/behaviour.md), increment 4 of its [implementation](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/implementation.md).

## Behaviour

- The import preview has an unticked checkbox, "Link words that have exactly one match in the French lexicon".
- Ticking it fetches the lexicon files needed and adds to the preview: "40 will be linked. 9 have several matches and 22 have none. You can link those later from the Library."
- Importing saves the notes, their cards and the links in one atomic batch. The result says "71 notes added, 40 linked." Auto-linked notes are marked "linked on import".
- Offline, the checkbox is disabled with "Linking needs a connection. You can link words later from the Library." If the lexicon cannot be loaded, the person can import without linking or try again.
- No checkbox appears when the deck's language has no lexicon.

## Acceptance criteria

- [ ] Ticked: links are saved in the same batch as the notes. Unticked: no links.
- [ ] A failing final write saves neither notes nor links.
- [ ] Offline, the checkbox is disabled and nothing is fetched.
- [ ] Notes with several matches appear in the Library's "can be linked" list.

## Out of scope

- Linking notes with several matches during import, and linking during backup restore.
