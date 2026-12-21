---
update: #39
base: f4b3d278fb7918cd1c34168515c02ab9f81e4e5ddf47b0742f0644fb645d901f
title: Link notes to lexemes
labels: expand, usecase
phase: 1
depends-on: #26, FD-24
---

A person links a note to a lexeme (lemma, part of speech, gender) so grammar cards can be generated later. Linking is always the person's choice and can always be changed, undone or reopened. This covers journeys J3 and J5 and exception paths E8–E11, E13 and E14 of the [linking spec](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/behaviour.md), increment 3 of its [implementation](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/implementation.md).

## Behaviour

- The Library shows "N notes can be linked · **Link words**" when checked notes have matches, plus how many are not yet checked.
- The **Link words** sub-page goes through those notes one at a time. It shows the note, its choices, and **Link**, **Not this word** and **Skip**. When there are several choices the person picks one, with the one matching the article or annotation preselected (*la livre* → feminine).
- After **Link** or **Not this word** the app announces the result with **Undo**. A "Check links" list holds linked notes that no longer match their text, have left the lexicon, or are not found.
- Edit note has a "Word" section: **Change** and **Unlink** for a linked note, **Find a word** for a declined one.
- Linked, unlinked and declined are events in the event log, and the latest one counts. Linking also saves the lexeme on the device in the same write. Notes, cards and schedules are never changed.
- A failed write, or a link changed in another window, saves nothing and shows the current state. A link is never removed automatically. Phrases are never offered a link.

## Acceptance criteria

- [ ] *l'oasis (f.)* offers one choice. *la livre* offers two, with the feminine one preselected.
- [ ] Link, Not this word, Skip, Undo, Change, Unlink and Find a word each write the expected single event, or nothing for Skip.
- [ ] The whole flow works by keyboard, with focus on the next note's **Link** after each decision.
- [ ] A lexeme removed by a lexicon update keeps the link, and the note appears under "Check links".
- [ ] Replay keeps the latest link event per note and drops links of deleted notes.

## Out of scope

- Auto-link on import (UC-41), backup and restore of saved lexemes (FD-25), linking the base-language side, and generating grammar cards (FD-19).

## Glossary

- Replaces "lexicon entry" with **lexeme**. Adds **link**, **saved lexeme**, **lexicon version** and **lexicon update**, as defined in the spec.
