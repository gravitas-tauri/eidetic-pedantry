---
id: FD-24
title: Lexeme lookup and lexicon updates on the device
labels: foundation
phase: 1
depends-on: FD-18
---

The app checks notes against the published lexicon, fetching only the files it needs, and keeps saved lexemes current after a lexicon update. This covers journey J6 and exception paths E6, E7, E15 and E17 of the [linking spec](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/behaviour.md), increment 2 of its [implementation](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/implementation.md).

## Behaviour

- After an online start, and after a note is added, edited or imported, the app checks each unchecked or stale note in the background. It cleans the target text with the language's cleaning rules (articles, `se`, annotations, `qn/qc`, `a/b`) and matches the lemma exactly, ignoring case and accents. It never delays capture or review.
- Only the lexicon file for the note's two-letter start is fetched, and it is kept in the browser's cache, so a second word in the same file fetches nothing. Lexicon files are never precached.
- Each note's check result (lexicon version, cleaned text, candidate IDs) is stored on the device only.
- At each online start the app fetches the manifest. After a lexicon update it refreshes every saved lexeme, re-checks notes with no match, marks saved lexemes whose ID was removed, and keeps them.
- Data gets a "Lexicons" panel showing each language's version, the result of the last update, the Wiktionary credit and **Check now**.
- Offline or failed fetches keep everything as it is and retry at the next online start. Unexpected failures are reported with `reportError`. Languages with no published lexicon show nothing.

## Acceptance criteria

- [ ] With stubbed fetches: a lexicon update, a 404 that recovers after refetching the manifest, a 500, a malformed file, a removed ID and a partial refresh each behave as specified.
- [ ] The database upgrade only adds stores. Existing events and settings are untouched.
- [ ] Offline, nothing is fetched and capture and review are unaffected.
- [ ] A Spanish deck shows no lexicon UI.

## Out of scope

- Linking screens and link events (UC-14), auto-link on import (UC-41), and backup and restore of saved lexemes (FD-25).
