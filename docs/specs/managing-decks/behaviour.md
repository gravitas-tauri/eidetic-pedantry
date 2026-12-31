# Managing decks

Status: current. [Implementation](implementation.md).

## Purpose

I can organise [**notes**](../../glossary.md#note) by topic and language pair.

## Find or create a deck

- From Library I open Decks. I see each [**deck**](../../glossary.md#deck) with its languages and note count.
- I open a deck to see its description and notes, or choose **+ New deck** even when the list is empty.
- I enter Travel, an optional description and German → French in the dialog. Creating it opens Travel, ready for **+ Add notes**.
- Back takes me to Decks. If the deck disappears before Add note opens, I see that it is unavailable and can return to Library. If the list or counts fail to load, I can retry before making changes.

## Deck languages

- I choose a [**target language**](../../glossary.md#target-language) to learn and a [**base language**](../../glossary.md#base-language) for meanings. Both lists offer English, French, German, Italian and Spanish offline. Neither starts with a selection.
- I need two distinct languages. A missing choice or a repeated language keeps my draft and focuses the missing choice or the duplicate base language.
- Each **note** belongs to one **deck**. Its [**cards**](../../glossary.md#card) use that pair even in a [mixed study session](../study-session/behaviour.md#card-languages).
- The pair stays fixed after creation, even when I delete the last **note**. This preserves the meaning of earlier reviews.

## Look after Travel

- **Rename deck** lets me edit the name or description. I can correct Travel to TRAVEL. The languages stay fixed.
- The description can record a shared source. Editing it leaves each note’s Source intact.
- **Delete deck** explains why I cannot delete a populated deck. For empty Travel I confirm its name and return to Decks. Cancel keeps Travel.
- Default is reserved. I cannot rename or delete it.

See the [deck guidelines](../../idle-design-musings.md#creating-and-managing-decks) for the dialogs.

## If a change cannot be saved

- Invalid input keeps my draft and focuses the first error.
- If another window changes the deck or adds a note before deletion, I can reload the list. The stale action writes nothing.
- A failed write keeps the dialog open for retry. Repeated submissions during a save have no effect.
- Cancelling or leaving before submission discards only the draft.

## Reference

| Rule | Result |
| --- | --- |
| Name | Trim surrounding whitespace. Reject blank names with “Enter a deck name.” |
| Uniqueness | Compare trimmed names ignoring case across all current decks. Reserve “Default” even before it exists. Show “Choose a different deck name.” |
| Rename | Exclude the selected deck from uniqueness checks. Allow case corrections. Disable Save when both trimmed values are unchanged. |
| Languages | For an invalid [pair](#deck-languages), show “Choose a target language.”, “Choose a base language.” or “Choose two different languages.” |
| Default | [First capture](../note-editing/behaviour.md#my-first-note) or [import](../note-importing/behaviour.md#languages) into Default creates it with the chosen pair. Choosing Travel leaves Default untouched. |
| Deletion | Only current notes count. Reusing a name creates a separate deck with its own history. |
| Persistence | Changes survive reopening offline. Notes, cards, schedules and review history stay intact. |

## Decisions

Deleting only empty decks prevents accidental loss. [Study](../study-session/behaviour.md) combines decks and selects exercises independently.

## Acceptance examples

- Leave either language blank or select German twice. Nothing is saved. Create German → French and delete its last note. The pair stays fixed.
- Create Travel offline, add a note from its page and reopen. Travel has one note. No other deck was created.
- Change only the description of a deck with eight notes. All eight sources and sixteen schedules survive.
- Reject blank names, “ default ”, a duplicate “ TRAVEL ” and equal languages.
- Add a note in another window while confirming deletion. Reload shows the note and its deck.
- Cancel deletion, then confirm twice on an empty deck. Only one deletion is recorded.
