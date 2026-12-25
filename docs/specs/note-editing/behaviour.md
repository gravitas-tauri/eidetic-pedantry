# Note management: functional specification

Status: planned. See [implementation notes](implementation.md) for persistence and concurrency details.

## Purpose

A note contains content; its cards have independent scheduling. Note management must work locally without an account or network once the app is available offline. Use accessible labels, keyboard-operable controls and clear loading, success and error feedback on desktop and mobile.

## Where it fits

From the Library, add a note or open Edit. Both work offline and return to the Library.

```mermaid
flowchart TD
  J1s1[J1 Add] --> J3s1[J3 Find a note]
  J3s1 --> J2s1[J2 Edit]
  J3s1 -->|no matches| E3[E3 Clear filters] --> J3s1
  J1s1 -->|deck unavailable| E1[E1 Keep draft]
  J2s1 -->|deck unavailable| E1
  J2s1 -->|leave| E2[E2 Confirm discard]
```

## Journey J1: Organise a new note

A learner has two decks, Travel defaults to recognition only, and the learner starts at **+ Add**.

1. **Person** chooses Travel, enters bonjour and hello, enters greetings and day one on separate lines under Note tags and selects Save.
2. **App** saves one note and one recognition card in Travel and shows “Saved.”

**End.** Add stays on Travel with empty content and tags. E1 leaves step 2.

## Journey J2: Move and retag a note

A learner opens bonjour with one reviewed card in Edit.

1. **Person** chooses School, clears Note tags and saves.
2. **App** moves the note and all its cards together and clears its tags.

**End.** The saved note retains its schedule and history. E1 leaves step 2 and E2 leaves step 1.

## Journey J3: Find a note

A learner opens the Library with 20 notes across three decks.

1. **Person** enters “HEL” in Search notes and chooses Travel, greetings and French under Deck, Note tag and Target language.
2. **App** shows the matching count and the single matching note, bonjour with meaning hello.
3. **Person** selects Edit on bonjour.

**End.** The editor opens. Searching writes nothing. E3 leaves step 1.

## Exception paths

### E3: No matches

- **Branches from:** J3.1 when no note meets all criteria.
- **Path:**
  1. **App** announces “No matching notes.” and keeps the filters available.
  2. **Person** selects Clear filters.
  3. **App** restores all rows and focuses Search notes.
- **Ends:** J3.1 with the library unchanged.


### E1: Destination unavailable

Branches from J1.2 and J2.2 when another window deletes the chosen deck or changes its languages.

1. **App** rejects the write and retains the draft.
2. **Person** checks the languages or selects another deck.

Ends at J1.1 or J2.1 with nothing written.

### E2: Leave a dirty editor

Branches from J2.1 on navigation.

1. **App** asks “Discard your unsaved changes?”
2. **Person** confirms to leave without saving or cancels to resume J2.1.

## Reference

Add starts on Default and offers existing decks. Edit offers only decks with the same ordered language pair to preserve the meaning and grammar. Cards inherit the note’s deck as defined by [deck languages](../choosing-deck-languages/behaviour.md). Enter one note tag per line. Trim each entry, ignore blanks and keep the first occurrence of each exact label. Unedited tags survive other edits unchanged.

### Note grammar

On capture, edit and Simple import, the target language recognises complete grammar annotations at the end of the text. French recognises gender (`m.`, `f.`, `m./f.`), number (`sg.`, `pl.`) and part of speech (`n.`, `adj.`, `v.`). Gender without an explicit part of speech indicates a noun. Keep unfamiliar or mixed prose, an annotation with no target text and annotations specific to separate alternatives intact.

For example, saving *les Touaregs (m./f. pl.)* with meaning *die Tuareg* keeps **les Touaregs** as target text on the note and its cards. Edit note shows three optional choices under **Word**. Part of speech is noun, Gender is masculine or feminine and Grammatical number is plural. The article, capitalisation, meaning, context and source are preserved.

Explicit grammar belongs to the [**note**](../../glossary.md#note), including values captured from annotations or imports. Manual choices take precedence over annotations. An [**article**](../../glossary.md#article) alone supplies lookup hints without filling fields. Leaving with unsaved explicit changes prompts the usual discard warning. Saving only grammar preserves schedules and review history.

#### Inherited grammar

On Edit, including [during study](../study-session/behaviour.md), each empty field uses evidence from the linked [**saved lexeme**](../../glossary.md#saved-lexeme) offline. Under “Word (optional)” the default option shows the value and “from linked word” or “Not specified” without evidence. Choosing a specific value records an explicit choice even if it matches the default. Choosing the default clears that override.

| Field | Evidence |
| --- | --- |
| [**Part of speech**](../../glossary.md#part-of-speech) | The linked word’s **part of speech**. |
| [**Gender**](../../glossary.md#gender) | The linked noun’s recorded **gender**. A specific French **gender** is compatible with masculine or feminine. |
| [**Grammatical number**](../../glossary.md#grammatical-number) | A plural-only noun supplies plural. Neither a dictionary headword nor a list of possible plurals establishes the number used. |

Mark the affected Library row and the Study question with “Check grammar” when explicit [note grammar](../../glossary.md#note-grammar) conflicts with the linked lexeme. In both editors identify the field, explain the evidence and how to clear or correct the choice. Recheck as the learner edits. A known distinct plural conflicts with a plural-marked lemma or a singular-marked plural. Compare the cleaned spelling with both the lemma and recorded plurals using the same case and accent normalisation as lookup. A spelling matching both forms or absent plural data alone is insufficient evidence of a conflict.

An explicit value wins for its field. Show “Check the link” with the conflicting value for incompatible choices. A **part of speech** conflict also prevents inheriting noun properties for a different use. Keep the explicit choices editable. [**Note tags**](../../glossary.md#note-tag) never supply grammar.

Changing the target text hides inherited values until the saved text matches the linked word. Unlinking, a missing copy or an unrelated spelling leaves explicit choices intact. A matching saved copy remains usable after removal from the dictionary. A failed read offers retry. Relinking and refreshing recompute defaults without marking the draft edited. Inherited values never enter lookup hints, saved **note** fields or exports of those fields. Viewing or saving an unchanged draft writes nothing.

## Create a note

- On Add note, opened with **+ Add** in the Library, enter target text and meaning, and optionally context and source. Target text and meaning must contain non-whitespace text; validation identifies missing fields without discarding input.
- For the first note in Default, choose [two distinct languages](../choosing-deck-languages/behaviour.md) for the default deck. Each selected deck supplies its own fixed pair. Trim content on save; omit blank optional fields.
- A successful save creates the note and its selected cards in the selected deck together, clears the content fields and reports success. The initial default deck is created if needed. [Card type choices](#card-type-choices) determine the cards.
- While saving, prevent duplicate submissions. If loading the default deck fails, show an error and offer retry. If saving fails, retain entries and offer another attempt. If another window chose a different default deck pair, show the saved languages and ask the person to check their entries before retrying.

For adding notes from a file, see the [note import specification](../note-importing/behaviour.md). Import creates new cards rather than restoring their scheduling or history.

## Card type choices

The learner can choose recognition and production for an individual [**note**](../../glossary.md#note), and set defaults for future notes added in the app in a [**deck**](../../glossary.md#deck). Recognition prompts with target text; production prompts with the meaning. New decks default to both; older decks without stored defaults retain recognition only. A new note and deck defaults require at least one type; existing cards may all be suspended. Deck defaults do not change existing notes or their [**cards**](../../glossary.md#card); moving a note does not apply the destination's defaults. These choices are separate from the global study filter.

Enabling a [**card type**](../../glossary.md#card-type) on an existing note creates its card if none exists. Disabling an existing card suspends it from study without deleting it, its identity, schedule or review history. Re-enabling a suspended card resumes that same card and schedule, rather than creating another. A content-only edit leaves cards unchanged. No ordinary type choice removes review history. The linked word offers a [read-only reference table](../viewing-inflected-forms/behaviour.md). Choose grammatical objectives in Study. Editing a note keeps its cards and review history. Use a new note for a different word. Cloze is outside this scope.

Saving note and card changes succeeds together or leaves them all unchanged. On a stale or failed save, retain the draft and explain the conflict or error; never create a duplicate card or silently overwrite another window's change. Work remains local and available offline.

On Add, choosing a different deck replaces the draft's card choices with that deck's defaults. If defaults change in another window, reject the save and retain the draft for review.

## List notes

- For **Link words** and **Check links** above the list, see [linking notes to lexemes](../linking-notes-to-lexemes/behaviour.md).
- The Library lists all current notes and starts with their number. Each row shows the target text, the meaning and the number of cards, with **Edit**, which opens the note's editor, and **Delete**, which opens the delete confirmation.
- Show loading, empty and retryable read-error states. Reload current notes on return from the editor, including after deletion; never present a read failure as an empty list. After a successful retry, focus moves to the note count.
- Search notes matches a trimmed, case-insensitive substring in target text, meaning, context or source. Accents matter. Combine it with one exact deck, note tag and target language in any combination. Empty criteria impose no restriction.
- Update results as controls change, preserving row order. Filters last for this Library visit. Deletion keeps remaining results filtered and moves focus within them or to the count. Link actions still cover the whole library. The direct editor remains usable with a known note ID.

## Edit a note

- Open a known note at `#/library/:noteId/edit`. Show loading, missing-note and retryable load-error states. Edit target text, meaning, context and source; require nonblank target text and meaning. Trim saved values and remove blank optional fields.
- The [linking part of the Word section](../linking-notes-to-lexemes/behaviour.md) uses the saved target text. It stays hidden while the target text or grammar has unsaved changes. Link decisions save independently of the note draft.
- Preserve identity and language pair. A content-only edit does not change cards, their scheduling state or the review log. An unchanged normalized save writes nothing but reports success. Card type changes follow [card type choices](#card-type-choices).
- On success, show saved feedback only while the displayed draft is unchanged. While loading or saving, block conflicting actions and navigation. Warn before leaving an unsaved draft or reloading it; browser unload also requests a warning for a dirty or busy editor.
- On save failure, retain the draft and allow retry. If the note changed or was deleted elsewhere, retain the draft, explain the conflict and disable save and deletion. Offer an explicit reload with confirmation; a failed reload or missing note retains the draft. A successful reload replaces it with the current note.

## Delete a note

- From the Library or the editor, require explicit confirmation in a dialog. It shows the note's target text and meaning and "This deletes the note and its 1 card. Review history is kept in the event log.", with the note's card count, and adds "Your unsaved changes will be lost." when the editor has an unsaved draft. Cancelling changes nothing and returns focus to the **Delete** that opened it. The [app navigation](../app-navigation/behaviour.md) spec describes the dialog.
- On success from the Library, remove the row, announce "Note deleted" and focus the next row. On success from the editor, return to the Library and announce "Note deleted". The note and its cards are no longer available for ordinary use; other notes and cards are unaffected. Deletion is not secure erasure and has no undo in this increment.
- While deletion is in flight, from the Library or the editor, block other actions and navigation, and warn before the tab is closed or reloaded. A failure keeps the dialog open with "Could not delete your note. Nothing was deleted. Please try again.", retains any draft and allows retry. A stale or missing note keeps the dialog open with "This note changed or was deleted elsewhere. Nothing was deleted." and disables deletion; the editor then handles it as the edit conflict above and focuses **Reload note**, and the Library reloads its list and focuses the same note's **Delete** or the nearest row, rather than deleting newer content.

## Offline, durability and recovery

After the app shell has been successfully loaded and cached, these local operations do not require a connection. Offline is not itself a save error and does not queue changes for a server. A first visit, uncached assets, unavailable local storage or browser eviction can prevent use; local persistence is not a backup. Drafts are held in the page, not durably saved, and can be lost on reload, tab closure or crash despite warnings. Retry is a deliberate user action, not an automatic background retry. Sync and cross-device conflict resolution are outside this scope.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | Travel owns the note and card. Repeated tags collapse and fields clear. |
| 2 | J2 | School owns the same note with no tags. Reviews and schedules match. |
| 3 | E1 | No partial save or deck recreation. Draft remains editable. |
| 4 | E2 | Cancelling retains the draft. Discard writes nothing. |
| 5 | J3 | Only notes meeting every criterion appear. Editing opens the matching note. |
| 6 | E3 | Clear filters restores the original order and search focus. |


1. Create a valid note offline after caching: it and its recognition card survive reopening; a failed local write leaves the form intact and creates neither.
2. List with no notes, with notes, and with an unavailable store: show distinct empty, populated and retryable error states; reopening after deletion excludes the deleted note.
3. Edit required and optional fields: reject blank required text, normalize saved content, preserve protected fields and card scheduling, and retain a failed draft.
4. Open the same note in two windows: after one changes or deletes it, a changed save or delete from the stale editor is rejected without discarding its draft; deliberate reload warns before replacement.
5. Cancel deletion and confirm deletion with a dirty draft, from the Library and from the editor: cancellation changes nothing and returns focus; confirmation removes current note and cards but retains the event and review history, and the Library announces "Note deleted".
6. With production enabled as a deck default, add a note: its selected cards have independent schedules. Changing the default leaves existing notes, cards and reviews unchanged.
7. Enable production on a recognition-only note, review it, disable it and re-enable it: the same production card and review history return with the same schedule; recognition is unchanged.
8. Race two editors enabling production or fail the save: no duplicate card or partial note and card changes appear; the losing draft is retained.

### Inherited grammar examples

| Given | Expected |
| --- | --- |
| Linked *maison*, no explicit choices | Noun and feminine appear from the linked word. Number stays unspecified. Saving a meaning edit stores no grammar. |
| Imported plural and linked *maison* | Explicit plural remains. A plural-only linked noun also supplies plural without an override. |
| Explicit masculine with a feminine noun | Masculine remains selected with a warning. Clearing it restores inherited feminine. |
| Explicit verb with a linked noun | Show the conflict and omit inherited noun properties. |
| Link changes or is removed offline | Only defaults change. Existing explicit fields, schedules and history survive. |

## Open questions

- Should imported notes inherit deck defaults? Proposed: yes, after the import preview makes the resulting card choices clear and stale defaults are handled atomically; until decided, the import specification retains recognition-only creation.
- How should visibility conflicts from restored backups be resolved? Proposed: specify a merge policy before promising cross-device restoration of type choices; existing individual-card settings do not guarantee it.
