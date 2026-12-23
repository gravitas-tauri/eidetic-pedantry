# Temporary plan for grammar and smart decks

Working decisions for the feature sequence. Retire this file once the relevant specs and issues capture the decisions.

## Sequence

1. **#141 — inherited grammar.** Resolve part of speech, gender and grammatical number from the note and linked saved lexeme. Explicit note grammar (including imports) wins per field. Show the source and flag incompatible evidence. Keep inherited values out of persisted note fields and lookup hints. Use the same resolution for later filtering.
2. **#41 — shared generated cards (parked).** Revisit the paused implementation before resuming. Keep reusable generation, atomic persistence and scheduling work. Replace the generic Drill type with actual question types. Agree eligibility rules before enabling generated cards in ordinary study.
3. **#53 — reusable selection.** Filter notes by source deck, note tag, language and effective grammatical properties. A standalone filtered session screen can wait.
4. **#134 — smart decks.** Extend the existing selection-only issue to generate missing questions on demand. Prioritise preview and duplication alongside create, edit and delete. Save the criteria locally and re-evaluate at session start. Keep a running queue fixed.
5. **#42 and #43 — regeneration and correction.** Preserve schedules for surviving questions and apply corrections across decks.
6. **#78 — reconsider unscheduled practice.** Use reusable smart decks for focused study. Defer a possible practice-all option on any deck and its grading rules. Avoid a standalone Drill workflow.
7. **UC-44 — separate Library and study decks.** See [issue #149](https://github.com/gravitas-tauri/eidetic-pedantry/issues/149). Defer manual derived membership and bulk additions until needed.

## Decisions

- A source deck owns the note and its target and base language pair. Smart decks select notes without moving them. Allow mixed pairs for recognition and production. Initially restrict grammatical configuration to one target language, with multiple base languages allowed.
- Learner note tags such as travel are independent of structured note grammar, lexeme properties and grammatical feature keys. A plural recorded on a note describes that use. A dictionary headword alone does not establish singular. Inflected forms come from the language pack and saved lexeme.
- A card represents a note, question type and grammatical selection. For generated questions include the linked lexeme in that selection. Alternatives share a question. Recognition and production have independent schedules. Deck membership never creates a second schedule or review history.
- Ordinary note edits retain history. Explain that a different word belongs on a new note. Relinking to a different lexeme must not transfer mastery of generated questions.
- In Manage decks, show base and smart decks. Choose a name, filters, question types and forms. Preview matching notes, missing links, unavailable forms, reused and new questions before saving. Duplicate copies configuration and reuses cards. Distinguish no matches, nothing eligible and read failure.
- Keep card existence, eligibility and explicit suspension separate. A card remains eligible while requested by a deck or explicit note choice, subject to suspension and study filters. Removing the last request preserves history and schedules for later reuse.
- Work locally and offline. Preserve backup and restore, append-only reviews and existing notes. Update the governing specs before each implementation.
