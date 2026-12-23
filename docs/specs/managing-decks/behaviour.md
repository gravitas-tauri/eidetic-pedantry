# Managing decks

Status: planned. See the [implementation](implementation.md).

## Purpose

A learner organises notes by language pair or topic and chooses defaults for new notes. Only [**decks**](../../glossary.md#deck) that own notes are in scope. Combined or filtered groups, assigning or moving notes, tags and study filters are separate work.

## Where it fits

From Library, open “Manage decks”. Return to Library with “Back to Library”. [Adding a note](../choosing-deck-languages/behaviour.md) and [importing notes](../note-importing/behaviour.md) still use Default. Creating another deck does not select it for either task.

```mermaid
flowchart TD
  J1s1["J1.1 Open Manage decks"] --> J1s2["J1.2 Deck list"]
  J1s2 --> J1s3["J1.3 Create"] --> J1s4["J1.4 Name and languages"] --> J1s5["J1.5 Save"] --> J1s6["J1.6 Created"]
  J1s2 --> J2s1["J2.1 Rename"] --> J2s2["J2.2 Name"] --> J2s3["J2.3 Save"] --> J2s4["J2.4 Renamed"]
  J1s2 --> J3s1["J3.1 Delete"] --> J3s2["J3.2 Confirm"] --> J3s3["J3.3 Delete deck"] --> J3s4["J3.4 Deleted"]
  J1s2 -->|empty| E1["E1 First deck"] --> J1s3
  J1s2 -->|read fails| E2["E2 Retry"] --> J1s2
  J1s2 -->|Default or contains notes| E3["E3 Protected actions"]
  J1s5 -->|invalid| E4["E4 Correct fields"]
  J2s3 -->|invalid| E4
  J1s6 & J2s4 & J3s4 -->|conflict| E5["E5 Refresh list"]
  J1s6 & J2s4 & J3s4 -->|write fails| E6["E6 Retry action"]
  J1s5 & J2s3 & J3s3 -->|repeat| E7["E7 One submission"]
  J1s4 & J2s2 & J3s2 -->|cancel or leave app| E8["E8 Discard draft"]
```

## Journey J1 — Create a German travel deck

**Who and when.** A learner has 12 notes in Default.

**Start.** Library.

1. **Person** selects “Manage decks”.
2. **App** reads local decks and current note counts and shows “Default · German → English · 12 notes”.
3. **Person** selects “Create deck”.
4. **App** shows empty “Name”, “Target language” and “Base language” fields and card defaults with Recognition and Production selected.
5. **Person** enters “Travel”, chooses German and French respectively and selects “Save”.
6. **App** checks the [rules](#reference), stores one deck and shows “Deck created.” and “Travel · German → French · 0 notes”.

**End.** The list contains 2 decks and the same 12 notes.

**Paths that leave this journey.** E1–E3 (J1.2), E8 (J1.4), E4 and E7 (J1.5), E5 and E6 (J1.6).

## Journey J2 — Rename a deck

**Who and when.** A learner has 8 notes and 16 cards in Travel.

**Start.** Manage decks after J1.2.

1. **Person** selects “Rename” beside Travel.
2. **App** shows “Travel” in “Name” and the fixed pair German → French.
3. **Person** replaces the name with “Berlin” and selects “Save”.
4. **App** checks the name, saves it on the same deck and shows “Deck renamed.”

**End.** The list shows Berlin with all 8 notes and their 16 cards intact.

**Paths that leave this journey.** E8 (J2.2), E4 and E7 (J2.3), E5 and E6 (J2.4).

## Journey J3 — Delete an empty deck

**Who and when.** A learner has Default and an unused Travel deck.

**Start.** Manage decks after J1.2.

1. **Person** selects “Delete” beside Travel.
2. **App** asks “Delete the empty deck ‘Travel’?” and offers “Cancel” and “Delete deck”.
3. **Person** selects “Delete deck”.
4. **App** checks the deck again, records its deletion and shows “Deck deleted.”

**End.** Only Default remains in the list. History remains in backups.

**Paths that leave this journey.** E8 (J3.2), E7 (J3.3), E5 and E6 (J3.4).

## Exception paths

### E1 — No decks

- **Branches from:** J1.2. **When:** The list is empty.
- **Path:**
  1. **App** shows “No decks yet.” and “Create deck”.
- **Ends:** J1.3. Nothing is created automatically.

### E2 — Cannot read decks

- **Branches from:** J1.2. **When:** Decks or counts cannot be read.
- **Path:**
  1. **App** hides actions and shows “Couldn’t load decks.”
  2. **Person** selects “Retry”.
- **Ends:** J1.2 without a write.

### E3 — Protected actions

- **Branches from:** J1.2. **When:** The learner sees Default or a deck with notes.
- **Path:**
  1. **App** omits both actions on Default and explains “Default is reserved for adding and importing notes.”
  2. **App** offers only “Rename” on other populated decks and explains “Only empty decks can be deleted.”
- **Ends:** List, no write.

### E4 — Invalid entry

- **Branches from:** J1.5, J2.3. **When:** An entry violates the [rules](#reference).
- **Path:**
  1. **App** retains the draft, shows the listed errors and focuses the first invalid field.
- **Ends:** J1.5 or J2.3 without a write.

### E5 — Another window changes the data

- **Branches from:** J1.6, J2.4, J3.4. **When:** Another window takes the proposed name, renames or deletes the selected deck, or adds a note before deletion.
- **Path:**
  1. **App** refuses the action and shows “Decks changed in another window. Check the list and try again.”
  2. **Person** selects “Reload decks”.
- **Ends:** J1.2 with the draft discarded and the other window’s work intact.

### E6 — Save or deletion fails

- **Branches from:** J1.6, J2.4, J3.4. **When:** Local storage cannot complete the action.
- **Path:**
  1. **App** keeps the form or confirmation open and shows “Couldn’t save deck changes. Try again.”
- **Ends:** J1.5, J2.3 or J3.3 with nothing committed.

### E7 — Repeated submission

- **Branches from:** J1.5, J2.3, J3.3. **When:** The person submits twice during one operation.
- **Path:**
  1. **App** ignores the repeat and keeps “Saving…” visible.
- **Ends:** The original J1.6, J2.4 or J3.4 determines the result. No second write.

### E8 — Cancel or leave

- **Branches from:** J1.4, J2.2, J3.2. **When:** The person selects “Cancel”, navigates away or closes the app before submission.
- **Path:**
  1. **App** discards the unsaved action.
- **Ends:** Deck list on cancellation, chosen destination on navigation or outside the app on close. Nothing stored.

## Reference

| Rule | Result |
| --- | --- |
| Name | Trim surrounding whitespace. Reject blank names with “Enter a deck name.” |
| Uniqueness | Compare trimmed names ignoring case across all current decks. Reserve “Default” even before it exists. Show “Choose a different deck name.” |
| Rename | Exclude the selected deck from uniqueness checks. Allow case corrections. Disable Save for an unchanged trimmed name. |
| Languages | Use the [local language list](../choosing-deck-languages/behaviour.md#reference). Require two distinct choices at creation. Show “Choose a target language.”, “Choose a base language.” or “Choose two different languages.” |
| Default | First capture or import creates Default with the chosen pair even with other decks present. Existing pairs stay intact. |
| Deletion | Count current notes only. Reusing a deleted name creates a separate deck with no inherited history. |
| Card defaults | New decks start with recognition and production selected; the learner can choose at least one at creation and change defaults later, including in Default. Older decks without stored defaults retain recognition only. Changes leave existing notes, cards, schedules and review history untouched. See [card type choices](../note-editing/behaviour.md#card-type-choices). Import follows its own specification. |
| Persistence | All actions work offline and survive reopening. They leave notes, cards, schedules and review history untouched. |

## Decisions

Combined and filtered groups need separate membership rules because they can span language pairs.

Default cannot be renamed or deleted, so learners can identify the destination for capture and import. The learner chooses both languages under [deck languages](../choosing-deck-languages/behaviour.md). English is optional so learners can keep meanings in their own language.

Refusing deletion of populated decks avoids accidental loss and moving meanings into a deck with the wrong languages. Learners can [move notes](../note-editing/behaviour.md) before deleting a deck.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | Offline creation persists Travel with German → French and 0 notes after reopening. Default keeps 12. |
| 2 | J2 | Berlin retains the same identity, languages, 8 notes, 16 cards and review dates. |
| 3 | J3 | Confirming removes only Travel. Recreating Travel leaves earlier history separate. |
| 4 | E1 + J1 | Create Travel first. First capture still creates Default with the chosen pair. Repeat with import. |
| 5 | E2 | Failed count read offers Retry and no actions. Retry shows the stored list. |
| 6 | E3 | Empty Default has neither action. Travel with 1 note allows rename only. |
| 7 | E4 | Reject spaces, “ default ”, “ TRAVEL ” on another deck, missing choices and equal languages. Keep draft. Allow Travel → TRAVEL. |
| 8 | E5 | Race each conflicting action against another window. Preserve the winning name, deletion or note and refuse the stale action. |
| 9 | E6 | Fail each write. Retry from the retained form completes exactly once. |
| 10 | E7 | Double submission of each action produces one result. |
| 11 | E8 | Cancel, navigate or close each form before submission. Reopening shows the original list. |
| 12 | Card defaults | Set production for Default and reopen offline. A future note can use that default; existing cards and reviews are unchanged. |
| 13 | Card defaults | A failed or conflicting save leaves the stored defaults and existing cards unchanged and lets the learner retry. |
