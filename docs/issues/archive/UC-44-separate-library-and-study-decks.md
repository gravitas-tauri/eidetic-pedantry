---
id: UC-44
title: Organise notes in the Library independently of study decks
labels: usecase, organize, study
phase: 4
---

Keep a word in one place in the Library and practise it in several decks. A learner can reorganise practice without moving the original note or losing progress.

## Relevant specs

- [Managing decks](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/managing-decks/behaviour.md)
- [Deck ownership and language pairs](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/choosing-deck-languages/behaviour.md)
- [Note editing and card type choices](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/note-editing/behaviour.md)
- [Study sessions](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/study-session/behaviour.md)
- [Scheduling](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/scheduling/behaviour.md)
- [Backup formats](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/file-formats/behaviour.md) and [restore](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/restore-backup/behaviour.md)

## Behaviour

- Separate the place where a learner keeps a note and its language pair from the decks they use to study it. Changes the roles of decks from #34, #35 and #97. Preserve the language rules and existing note and card identities.
- In the Library, make the source of a note clear. In deck management, distinguish changing a study selection from moving or deleting source material.
- A deck can request question types and grammatical selections for matching notes. Coordinate with #38, #41 and #134. Keep smart deck filtering, preview, duplication and on-demand generation in their respective work.
- The same note, question type and grammatical selection share one card, schedule and review history across decks. Changing or removing a study deck preserves the source notes and review history.
- Keep existing data usable offline. Specify the mapping for existing decks and backups before changing storage. A failed operation must leave the original data usable and explain how to retry.

## Acceptance criteria

- [ ] Open an existing Library offline. A French–English note retains its meaning, language pair, tags, link, cards and review history. Its existing study selection remains available.
- [ ] Find the source of a note studied in two decks. Correct its meaning once and see the correction in both decks.
- [ ] Review the same present-tense question through one deck. The other reflects the same due date. A different question type on the same note retains its own schedule.
- [ ] Remove one study deck. Its notes remain editable in the Library and the other deck retains its cards and progress.
- [ ] Verify a backup round trip and a failed save without losing notes, selections, schedules or reviews.

## Out of scope

- Building the smart deck editor, introducing a separate practice mode, or implementing manual bulk membership.
- Changing the scheduling algorithm or resetting review history.

## Glossary

- **Library** — where learners keep, organise and edit notes and their language pairs.
- **Study deck** — a reusable selection of questions for practice. A card can participate in several study decks.
- **Smart deck** — a study deck that selects notes by saved criteria and requests questions for them. Align the name with “dynamic deck” in #134.

## Open questions

- Should each existing source deck appear as a named Library collection with a corresponding study deck? This would preserve familiar names, capture destinations and study choices without copying notes.
- Can smart decks and future manually selected decks mix language pairs? Proposed approach: keep each note’s pair, show it during study and apply language-specific grammatical selections only to compatible target languages.
- What should ordinary Study include when the last deck requesting a generated question is removed? Proposed approach: retain its history and exclude it until requested again.
