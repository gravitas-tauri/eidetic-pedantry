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
- Every deck follows these rules, including one called Default from an earlier version of the app.

See the [deck guidelines](../../idle-design-musings.md#creating-and-managing-decks) for the dialogs.

## Changes from another device

My devices can change decks separately before they [sync](../syncing-data/behaviour.md) or I [restore a backup](../restore-backup/behaviour.md). The app combines the changes without asking, and every device shows the same decks.

- **Same name.** Both decks stay, whatever their languages. The one created later gets a number, such as “Travel 2”. I can rename either.
  - The number skips names that another deck already has. If the other deck is renamed or deleted, the number goes.
- **Deleted on one device, used on the other.** The deck stays if it has notes. Otherwise it stays deleted, even if the other device renamed it.
  - If I later delete or move its last note, the deck goes too. If I have changed its details since, it stays.
- **Deleted on both devices.** It stays deleted.
- **Different details.** A new name, description and choice of card types all apply. If both devices change the same detail, the later change wins.
- **Default decks from earlier versions.** If two devices each have one with different languages, both stay with their own notes, cards and reviews.
  - The one created first keeps its name. The other becomes a separate deck named after its target language, such as “Italian”. If I had already renamed it, it keeps my name.
  - Saved filters follow their own deck. **Repeat** is kept only on the device, so a **Repeat** limited to either deck finds nothing until I start a different session.

## If a change cannot be saved

- Invalid input keeps my draft and focuses the first error.
- If another window changes the deck or adds a note before deletion, I can reload the list. The stale action writes nothing.
- A failed write keeps the dialog open for retry. Repeated submissions during a save have no effect.
- Cancelling or leaving before submission discards only the draft.

## Reference

| Rule | Result |
| --- | --- |
| Name | Trim surrounding whitespace. Reject blank names with “Enter a deck name.” |
| Uniqueness | Compare trimmed names ignoring case across all current decks. Any name can be used, including “Default”. Show “Choose a different deck name.” |
| Rename | Exclude the selected deck from uniqueness checks. Allow case corrections. Disable Save when both trimmed values are unchanged. |
| Languages | For an invalid [pair](#deck-languages), show “Choose a target language.”, “Choose a base language.” or “Choose two different languages.” |
| New decks | Each has a name I chose and its own identity, including one created by [first capture](../note-editing/behaviour.md#my-first-note) or [import](../note-importing/behaviour.md#languages). Decks created on two devices are always separate. |
| Deletion | Only current notes count. Reusing a name creates a separate deck with its own history. |
| Persistence | Changes survive reopening offline. Notes, cards, schedules and review history stay intact. |

## Decisions

Deleting only empty decks prevents accidental loss. [Study](../study-session/behaviour.md) combines decks and selects exercises independently.

The app never names a new deck for me. A name it chose would say nothing about the languages or topic. It only tells apart decks that [came from different devices](#changes-from-another-device) with the same name.

Decks called Default from earlier versions share one identity on every device. They keep it when renamed, so their notes, cards and reviews stay attached. Two of them with different languages cannot be one deck, so they are separated when the devices combine.

A number is worked out from the decks in use rather than saved as a name. Devices that combine in a different order therefore agree, and nobody’s own name is overwritten.

Another device deleted a deck that stays only for its notes. Once they are gone, keeping it would undo that deletion.

## Acceptance examples

- Leave either language blank or select German twice. Nothing is saved. Create German → French and delete its last note. The pair stays fixed.
- Create Travel offline, add a note from its page and reopen. Travel has one note. No other deck was created.
- Change only the description of a deck with eight notes. All eight sources and sixteen schedules survive.
- Reject blank names, a duplicate “ TRAVEL ” and equal languages.
- Name a deck “Default” when no other deck has that name. It is accepted. A second one is refused.
- Create a first deck on each of two devices. They have different identities.
- Rename a Default deck from an earlier version to Travel, back up and restore. It is still called Travel, with the same notes, cards and reviews.
- Delete an empty Default deck. It stays deleted after reopening. With notes it cannot be deleted.
- Add a note in another window while confirming deletion. Reload shows the note and its deck.
- My phone has Travel for German → French and my laptop later creates Travel for Italian → English. After combining, each has Travel and Travel 2. I rename Travel to Trips, and Travel 2 becomes Travel.
- My phone deletes empty Travel and my laptop adds a note to it, before or after. Travel stays with its note. If the laptop only renames it, Travel stays deleted.
- My phone renames Travel to Holiday and my laptop later changes its card types. Both changes apply.
- My phone has an older Default for German → French and my laptop has one for Italian → English. After combining, each has Default and Italian with the right notes, cards and reviews. Notes I then add to Default on a laptop that has not combined yet still arrive in Italian.
- Cancel deletion, then confirm twice on an empty deck. Only one deletion is recorded.
