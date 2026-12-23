---
update: #134
base: 4020414e813c15557946fdc03bf68dcb7ef8feb08dc6cf08522a0306dbdfd899
title: Save and reuse dynamic decks
labels: organize, study, usecase
phase: 4
depends-on: #53
---

Save a themed selection of cards as a named dynamic deck and study it again offline. For example, a learner can practise cards from several French decks whose notes carry the travel tag.

## Behaviour

- Reuse the filtered session rules from #53. Save the selection criteria locally so the learner can return to the theme without entering the filters again. Criteria can include note tags, grammatical forms, decks and languages.
- Evaluate the criteria against current cards at each session start. Apply the usual scheduling rules and keep the running queue fixed.
- Keep each note and all its cards in their original deck, as defined by #97 and #35. A card can match several dynamic decks and keeps one schedule and review history across them.
- Distinguish an empty selection from a selection with no cards due. Keep the saved criteria in both cases.
- If saving fails, retain the draft for retry. If the selection cannot be read, explain the failure and offer retry without starting an unfiltered session.

## Acceptance criteria

- [ ] Save a travel selection across two decks, reopen offline and start a session without entering the criteria again.
- [ ] Add the travel tag to one note and remove it from another. The next session uses the updated matches and the running queue stays unchanged.
- [ ] Grade a card that matches two dynamic decks. Both reflect the same updated schedule and only one review is recorded. The note and its cards keep their original deck.
- [ ] Show distinct feedback for no matches, no eligible cards and a failed read. None of these outcomes starts an unrestricted session.
- [ ] A failed save keeps the criteria available for retry.

## Out of scope

- Assigning individual cards to different source decks, copying cards or maintaining independent schedules per dynamic deck.
- Generating cards for grammatical forms.

## Glossary

- **Dynamic deck** — A named, saved set of criteria that selects existing cards for study.

## Open questions

- Which criteria and combinations should the first version support? How should a form match a card?
- How should learners rename, edit or remove a saved selection?
- What should happen when a referenced deck is deleted or a note tag is renamed?

