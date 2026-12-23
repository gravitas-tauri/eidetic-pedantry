---
id: UC-43
title: Create and study cloze cards
labels: usecase, expand
phase: 2
depends-on: UC-13
---

Let a learner practise a sentence in context by creating and reviewing a cloze card. Production and recognition choices are covered separately by #38.

## Relevant specs

- [Note management and card type choices](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/note-editing/behaviour.md#card-type-choices)
- [Study session](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/study-session/behaviour.md)
- [Scheduling](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/scheduling/behaviour.md)

## Behaviour

- Define the authoring and review experience for a sentence with a blank, including what the learner sees before and after reveal.
- Specify how cloze content relates to a note and how cloze cards are created, edited, disabled and resumed without losing review history.
- Update the relevant specs before implementation, and support local, offline use.

## Acceptance criteria

- [ ] The agreed authoring rules and validation are specified and tested, including missing or invalid content.
- [ ] A learner can create and review a cloze with an independently scheduled card and see its answer after reveal.
- [ ] Editing or disabling a cloze follows the agreed identity and scheduling rules and preserves review history.
- [ ] Failed writes leave the note, cards and history intact; the feature works offline after the app is cached.
- [ ] Backup and restore preserve cloze content, cards and review history, with compatibility and conflict handling specified and tested.

## Open questions

- Where is the sentence stored, and how does the learner mark the blank? Proposed: a dedicated sentence field with an explicit marked span.
- Can one sentence have multiple blanks or generate several cards? Proposed: one blank and one card initially.
- What happens to a card and its schedule when the sentence or blank changes? Proposed: preserve its identity for corrections, with explicit confirmation for changes that alter what is tested.
- How do deck defaults and import apply when cloze content is missing? Proposed: never generate a cloze without valid authored content.

## Out of scope

- Automatic sentence generation and typed-answer grading.