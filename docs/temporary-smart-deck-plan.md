# Temporary plan for grammar and saved filters

Working decisions for the feature sequence. Retire this file once the relevant specs and issues capture the decisions.

## Sequence

1. **#141 — inherited grammar.** Resolve part of speech, gender and grammatical number from the note and linked saved lexeme. Explicit note grammar (including imports) wins per field. Show the source and flag incompatible evidence. Keep inherited values out of persisted note fields and lookup hints. Use the same resolution for later filtering.
2. **#41 — shared generated cards (parked).** Revisit the paused implementation before resuming. Keep reusable generation, atomic persistence and scheduling work. Replace the generic Drill type with actual question types. Agree eligibility rules before enabling generated cards in ordinary study.
3. **#53 — Study selection.** Use the same selection rules for saved filters and one-off learning objectives. Match any selected source deck and every selected tag. Grammar objectives restrict note practice to the corresponding linked word classes.
4. **#134 — on-demand generation and saved filters.** Preview without writing cards. At session start, re-evaluate saved and unsaved objectives identically. Reuse existing applicable cards and create missing questions only when a reliable answer can be generated. Exclude inapplicable cards without deleting their schedules or history. Keep the running queue fixed.
5. **#42 and #43 — regeneration and correction.** Preserve schedules for surviving questions and apply corrections across decks.
6. **#78 — reconsider unscheduled practice.** Use saved filters for focused study. Defer a possible practice-all option on any deck and its grading rules. Avoid a standalone Drill workflow.
7. **UC-44 — separate Library and study decks.** See [issue #149](https://github.com/gravitas-tauri/eidetic-pedantry/issues/149). Defer manual derived membership and bulk additions until needed.

## Decisions

- A source deck owns the note and its target and base language pair. Saved filters select notes without moving them. Check each grammatical question against the language pack for its source deck and the linked lexeme.
- Learner note tags such as travel are independent of structured note grammar, lexeme properties and grammatical feature keys. A plural recorded on a note describes that use. A dictionary headword alone does not establish singular. Inflected forms come from the language pack and saved lexeme.
- A card represents a note, question type and grammatical selection. For generated questions include the linked lexeme in that selection. Alternatives share a question. Recognition and production have independent schedules. Deck membership never creates a second schedule or review history.
- Ordinary note edits retain history. Explain that a different word belongs on a new note. Relinking to a different lexeme must not transfer mastery of generated questions.
- Manage saved filters in Study. Saving remembers criteria and does not create cards. Preview and start use the same applicability checks. Skip unsupported forms and forms without enough data to generate a question. Distinguish no matches, nothing eligible and read failure.
- Keep card existence, eligibility and explicit suspension separate. A card remains eligible while requested by a deck or explicit note choice, subject to suspension and study filters. Removing the last request preserves history and schedules for later reuse.
- Work locally and offline. Preserve backup and restore, append-only reviews and existing notes. Update the governing specs before each implementation.
