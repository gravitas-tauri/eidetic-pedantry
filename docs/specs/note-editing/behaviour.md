# Note management

Status: current. [Implementation](implementation.md).

## Purpose

I can capture a [**note**](../../glossary.md#note) offline, find it again and correct it without losing progress.

## Create a note

- I choose **+ Add notes → Add a note** and check the destination and its [languages](../managing-decks/behaviour.md#deck-languages).
- Opening the form from Travel selects Travel. From Library I start on the first deck.
- I enter *bonjour* and *hello*. Both fields need more than whitespace. Missing values are identified without clearing anything.
- I can check Grammar, add [tags](../../idle-design-musings.md#notes), context and a source. Tags are trimmed, blanks ignored and the first occurrence of each exact label kept.
- Save trims the text, omits blank optional fields and returns me to the list. The note, both vocabulary cards and any first deck are saved together.
- If the destination disappears or its languages change, I keep my draft to check or redirect. Nothing recreates a deleted deck.

## My first note

- With no decks, I enter a deck name and choose its [languages](../managing-decks/behaviour.md#deck-languages) before saving. For German → French I enter *der Lehrer* as target text and *le professeur* as meaning. I check the languages myself. The app does not detect or translate the text.
- If the deck cannot load, I can retry before saving. Cancelling leaves no partial deck.
- Without a name, Save is blocked with “Enter a deck name.” My draft stays and the name gets focus.
- If another window has just created a deck with the same name, nothing is saved. I see that deck selected with its languages and keep my draft to check before submitting again. A different name creates a separate deck.

## List notes

- I see the number of notes. Each row shows the word, meaning and grammar status. In Library it also shows the deck.
- I can search and filter the list, open a note to edit it or [review grammar](../linking-notes-to-lexemes/behaviour.md) across the whole Library.
- I see how many notes match. With no matches I can clear the filters to restore the original order and focus Search notes.
- The list refreshes when I return. I can distinguish loading, an empty list and a read error. A successful retry focuses the note count.
- I can search any part of the target text, meaning, context or source. Search ignores case and surrounding spaces but respects accents.
- I can combine search with one deck, tag and target language. Each selected filter must match exactly.
- Results update as I type and keep their order. My filters last for this Library visit, including after deletion.

## Edit a note

- I open a note from a list or [during study](../study-session/behaviour.md#correct-a-note). The deck and language pair stay fixed.
- I can edit the same fields as on Add note, delete saved hints, choose a dictionary entry under Grammar and inspect its [forms](../viewing-inflected-forms/behaviour.md).
- Saving applies my changes and returns to the starting deck, Library or my study question. Cancel follows the [draft safeguards](../app-navigation/behaviour.md#going-back).
- Saving only content keeps the same cards, visibility, schedules and history. Unedited tags survive unchanged. An unchanged draft writes nothing.
- [Save](../../idle-design-musings.md#forms-and-page-layout) is disabled until I make a change. Undoing every change disables it again. Changing only the dictionary choice or deleting a hint counts as a change.
- I see distinct loading, missing-note and retryable read errors. Loading or saving blocks competing actions and navigation. Closing or reloading a busy or unsaved editor requests a browser warning.
- If saving fails I can retry with my draft. If the note changed or was deleted elsewhere, I see the conflict and cannot save or delete. Only a confirmed, successful reload replaces my draft.

## Delete a note

- In the editor I choose Delete note. The list and Study do not offer it. The confirmation shows the word, meaning and actual card count, explains that review history stays in the event log and warns about losing unsaved changes.
- Focus starts on Cancel. Cancelling, pressing Escape or tapping outside returns focus to Delete and keeps the draft.
- Confirming removes only this note and its cards from use. The app announces “Note deleted” and I return to Library. If I started from a deck I return there instead. Focus moves to the note count or “No notes yet.”
- While deleting, closing or reloading requests a browser warning. A failed write keeps the dialog and draft open for retry. A stale or missing note disables confirmation. On closing I can reload the note.
- Deletion has no undo and does not securely erase history.

## Reference

### Note grammar

On Add note, Edit note and [import](../note-importing/behaviour.md#explicit-and-inferred-grammar), the target language recognises grammar labels at the end of the text, such as *(f.)*, *(m. pl.)* or *(adj.)*. Saving moves them from the text into hints. The same precedence rules apply everywhere. A label that contradicts itself or a saved hint blocks Save. I see the reason and keep my draft until I correct the label or delete the hint.

For example, saving *les Touaregs (m./f. pl.)* keeps **les Touaregs** as target text. Edit note shows noun, masculine or feminine, and plural as read-only hints under **Grammar**. I can delete each hint but cannot edit it. Articles and other clues in the text also help matching but are not shown as saved hints.

Under Grammar I see saved hints separately from the dictionary entry. Hints help [match a word](../linking-notes-to-lexemes/behaviour.md). An explicit number hint also guides vocabulary display. Only the chosen entry supplies grammar exercises. Tags never supply grammar.

#### Inherited grammar

- The saved word supplies its part of speech, noun gender and any plural-only restriction offline. A list of possible plurals alone does not establish number.
- A singular hint on a distinct known plural, or a plural hint on the singular headword, is a conflict. Compare spelling with the headword and recorded plurals using the lookup rules. Identical spellings or absent plural data alone prove no conflict.
- Changing the word refreshes the displayed evidence. Clearing a saved choice leaves the remaining hints intact. A failed read offers retry.
- Dictionary details never become saved hints or exported hint fields.

## Decisions

- If devices hide or show the same **card** independently, [sync settles it](../syncing-data/behaviour.md#r2--what-travels) without asking.

Choose exercises in [Study](../study-session/behaviour.md). Manual capture creates recognition and production regardless of historical deck defaults. [Import](../note-importing/behaviour.md) creates the same pair. Study can supply a missing direction for older notes. Use a new note for a different word.

### Offline, durability and recovery

After the app shell has been successfully loaded and cached, these local operations do not require a connection. Offline is not itself a save error and does not queue changes for a server. A first visit, uncached assets, unavailable local storage or browser eviction can prevent use; local persistence is not a backup. Drafts are held in the page, not durably saved, and can be lost on reload, tab closure or crash despite warnings. Retry is a deliberate user action, not an automatic background retry. Sync and cross-device conflict resolution are outside this scope.

## Acceptance examples

- Save the first note offline and submit twice. On reopening, one deck owns one note and both directions. Failure on the final write leaves none of them.
- With no decks, add a note from Library. Nothing is saved until I name the deck and choose its languages.
- Save first notes in two windows, both naming the deck Travel. The second draft stays unsaved with Travel selected. Saving again adds it there. With different names each note has its own deck.
- Search for HEL in Travel with the French and greetings filters. Only *bonjour · hello* matches. Clear its tags and check both schedules survive.
- Save offline and reopen. A failed save keeps the draft and creates neither a note nor a card.
- Open Edit note during study. Save is disabled. Change the meaning and Save becomes available. Restore the original meaning and Save is disabled again.
- Edit in two windows. A stale save or delete leaves the newer content intact and retains the stale draft until an explicit reload succeeds.
- Cancel deletion with unsaved edits, then confirm. Only confirmation removes the note. Its review history remains.

- Adding manually in a recognition-only deck creates both directions. Edit keeps the deck and both schedules fixed.
- Imported *maison* with a masculine hint shows the conflict with the feminine entry. Choosing that entry and saving deletes the masculine hint and makes its feminine forms available.
- Delete a hint and cancel. The hint remains. Delete it and save, and it stays deleted after reopening.
- Type *la tour (f.)* and save. The target text becomes *la tour*, the feminine noun links and Edit note shows noun and feminine as hints.
- Type *la tour (m. f.)*. Save is blocked with the reason. The same happens if I type *(m.)* on a note with a saved feminine hint, until I delete the hint.
- Type *la tour (m.)* and save. The explicit masculine hint takes precedence over the article, so the masculine noun links.
