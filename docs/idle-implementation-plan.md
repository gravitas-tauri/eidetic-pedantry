# Plan: bring the app in line with the IDLE guidelines

Temporary sequencing for the [IDLE guidelines](idle-design-musings.md). The [specs](specs/README.md) govern behaviour and take precedence. Delete this file when the last step merges.

## Starting point

- The guidelines have been written into the specs, which are marked `planned`. No application code has changed on this branch.
- The work is making the code match those specs. Step 0 records the decisions that settled their open rules.
- Baseline before any change: 822 tests pass, lint and type checks are clean.

### Main gaps

| Guideline | Today | Step |
| --- | --- | --- |
| One full-width row with ›, ▶, Choose or … | Each page has its own rows, links and icon buttons | 1 |
| Cancel left, Save right, no footer on Add and Edit | Save and Cancel sit under the form. Tabs stay visible | 1, 4, 6 |
| Settings is a tab with data dialogs | Data tab, with Settings, backup, restore and purge as separate pages | 2 |
| Deck page with notes, description, Rename and Delete | A single list with inline forms. No deck page or description | 3 |
| **+ Add notes** dialog in Library and on decks | **+ Add** links to manual entry. Import is under Data | 4 |
| Import always creates recognition and production | Import asks for card types when it creates a deck | 4 |
| Tags as removable pills, one field everywhere | Textareas with different separators in the editor and import | 4 |
| Exactly one match without a conflict links automatically | Only after choosing it, or ticking a box on import | 5 |
| One Grammar section, committed by Save | Hint dropdowns, a draft chooser and a link panel that writes immediately | 6 |
| Review grammar covers ambiguity, conflicts and removals | Two separate queues in modal dialogs. Hint conflicts are not listed | 6 |
| Missing vocabulary directions created at start | Only grammar cards are created | 7 |
| Word type filter | Absent. Types follow from the exercises | 7, 8 |
| Prompt and answer format, one cue per line | Cues joined with “ · ”. English labels. No meaning on Gender or Plural | 7 |
| Decks and filters start with one tap | Choosing decks opens a configuration screen | 8 |
| Flip both ways, grade row always reserved | Reveal is one-way. Grades appear on reveal | 9 |
| Grammar can be corrected during study | Word controls are hidden in a session. No skip rules | 9 |

## Step 0: decisions

Settled and written into the guidelines and specs.

| # | Decision | Affects step |
| --- | --- | --- |
| D1 | Automatic and deliberate links are stored alike. No new `via` value. | 5 |
| D2 | Being offline only delays linking. Checks at start, on reconnection, after a note change and on **Check now** link any note with one compatible match that was not explicitly unlinked. This covers existing notes and restored backups without a migration. The count appears under Lexicons. | 5 |
| D3 | A wrong hint is removed, never overridden. Choosing a word deletes the hints it contradicts, shown before saving. Undo restores them. | 5, 6 |
| D4 | Hints come from an import column, labels such as `(f.)` in the text, or implied wording. They guide matching. Explicit number hints also guide vocabulary display. Contradictory explicit hints are an error that rejects the file or blocks Save. Explicit beats implied, and otherwise all apply. Saved hints are read-only and can be deleted. | 4, 5, 6 |
| D5 | Delete note lives in the editor only. | 3, 6 |
| D6 | A … button beside each saved filter holds Edit, Rename, Duplicate and Delete. | 8 |
| D7 | Deck pages and the Study lists get their own addresses. `#/data/settings` redirects to `#/data`. | 1, 3, 8 |
| D8 | Context appears as the last line of the answer. | 7 |
| D9 | The answer names the gender when the article hides it, as in *l’école*. | 7 |
| D10 | Implied hints exclude matches like explicit ones but are never stored. A match that conflicts with any hint does not link, even if it is the only one. | 5 |
| D11 | Backups with a deck description or word type filter may not restore in an older app version. Older backups still restore. | 3, 7 |
| D12 | An explicitly unlinked note stays unlinked until its text or hints change. **Clear choice** and Undo both write `noteUnlinked`. Older `noteLinkDeclined` events have the same effect. | 5, 6 |

## Steps

Each step is a reviewable change that leaves the app working. Write the failing tests for its acceptance examples first.

### 1. Shared controls and page frame

- Add to `src/shared/ui`: a list row that renders as a link or a button with its cue and accessible name, a general dialog, and toggle pills.
- Extract the dialog from `ConfirmDialog.vue` so focus, Escape, busy state and return to the opener are handled once. Move the hand-written dialogs in `SessionFilters.vue` and `WordChoices.vue` onto it as their steps arrive.
- Let a page supply its header controls through `src/shared/ui/pageHeader.ts`: a primary action, or Cancel and Save tied to a form. Use × and ✓ with accessible names, as in the prototype.
- Add route metadata for hiding tabs.
- Turn View stats into a › row as the first use.

Main files: `App.vue`, `AppHeader.vue`, `router.ts`, `pageHeader.ts`, `base.css`.

### 2. Settings

- Merge `DataPage.vue` and `SettingsPage.vue` at `#/data`, titled Settings, with Lexicons and About on the same page.
- Open backup, restore and purge as dialogs over Settings. Their existing addresses open the matching dialog.
- Keep purge usable when storage cannot open. It is rendered by `App.vue` for that reason, so share the dialog body between both entry points.
- Explain an unavailable backup immediately instead of after a tap. Show saved preferences in Theme and Session defaults rows. Give each dialog Cancel and Save, with Save disabled until a value changes or needs repair.
- Keep preference drafts inside their dialogs. Check the restored theme, failed purge recovery and browser Back after closing several dialogs.

### 3. Decks

- Add an optional `description` to the deck record. Cover the model, replay validation, the strict field list in `json.ts`, the rename command, restore and round-trip tests. Decks without one stay valid.
- Rename currently rejects an unchanged name. Accept a description-only change.
- Replace the list with rows and add the deck page: language pair, description, Rename, Delete and notes. Reuse the Library note rows.
- Create and rename in dialogs. Open the new deck after creation. Explain why a populated deck cannot be deleted.
- Resolve the return route from the starting deck, falling back to the fixed parent. It needs the deck page’s address, so it belongs here rather than in step 1.

### 4. Adding and importing notes

- Add the **+ Add notes** dialog to Library and deck pages. Pass the starting deck to both destinations.
- Move Import to the Library area, keeping `#/data/import`. Remove the card type choice and always create both directions, ignoring older deck defaults.
- Build one tag field for Add, Edit and Import: Enter or comma finishes a tag, pasted lists split, duplicates are ignored, and unfinished text is included on save. Existing tags that contain a comma must survive an unrelated edit.
- Replace the collapsed “Context, source and tags” section with visible fields.
- Save on Add note returns to the starting list instead of clearing the form for another entry.

### 5. Grammar decisions and automatic linking

This is the foundation for steps 6 to 9. Everything that asks “does this note need a decision?” must use one answer.

- Add a pure function in `src/core` that classifies a note as linked, needing a choice (several or conflicting matches, or a removed entry), explicitly unlinked, unmatched, unchecked or not a word. Library counts, Review grammar, the objective screen, Study eligibility and the session card all use it.
- Follow the [decision table](specs/linking-notes-to-lexemes/implementation.md#boundaries-and-design). Treat older `noteLinkDeclined` events as `noteUnlinked` and stop writing them. Derive a text or hint change since the decision from the event log.
- Move the compatibility check out of `note-import/linking.ts` so capture, edit, import and background checks agree on “exactly one match”. It must also report a conflict.
- Resolve explicit and implied hints in one shared function. Keep rejecting files with contradictory explicit hints, and block Save for them on Add note and Edit note.
- Let implied hints exclude matches. They currently only affect ranking. Treat *die* as a feminine singular or any plural, and *ein* as masculine or neuter.
- Add the German placeholders *jmd*, *etw* and their case forms. The German pack does not recognise them today.
- Add a storage operation that removes contradicted hints and writes the link in one transaction, with a matching Undo. Cover both adapters.
- Link on save when the lookup has finished, otherwise in the background check. Write the links from one pass as one transaction, because each single write replays the whole log.
- Add the connection returning as a trigger for the background check. Today it runs only at start, after note changes and on **Check now**. Include notes already checked by earlier versions.
- On import, remove the linking checkbox and check words automatically when online. Notes imported offline link in a later check.

### 6. Note editor and Review grammar

- Replace `GrammarFields`, `DraftWord` and `WordSection` with one Grammar section showing read-only hints with a delete action, the dictionary entry, inline **Choose** rows, Change and Clear choice. Keep View inflected forms.
- Hold the choice in the draft until Save. A choice alone enables Save, and undoing every change disables it. Keep the clear retry when the note saves but the link does not.
- Name the hints a choice will remove before Save. Cancel, or clearing the choice, brings them back.
- Rebuild `LinkWords.vue` as an inline list using the same choices and hint deletion. Saving is immediate, with Undo and focus on the next word.
- Remove edit and delete icons from note rows. Return to the starting list after deletion.
- Show one **Review grammar** row in Library with a single count, and unchecked notes separately.

### 7. Question selection and card wording

- Extend the start transaction to create missing recognition and production cards together with grammar cards. Recheck inside the transaction so two windows cannot create duplicates. Leave suspended and buried cards alone.
- Add word types to the criteria. Omit the field when empty, so existing filters keep their identity and stay readable by older versions. Existing filters without it must still load.
- In `presentation.ts`, respect supplied articles, explicit number hints and reliably plural forms for vocabulary. Default shared spellings to singular unless plural is specified.
- Label Gender and Plural clearly without separate number cues. Test the singular article on Gender. On Plural, show the singular prompt and each plural answer with the appropriate definite article where available. Test *der Lehrer* → *die Lehrer* alongside *das Haus* → *die Häuser*. Preserve case and number cues on case exercises.
- Combine the case-specific article and noun in one Declension answer and count it once. Exclude both nominatives from German noun Declension choices, counts, preview and study. Retain the full reference table. Verify six Declension questions for a fully documented noun, plus Gender and Plural. Check plural-only nouns and leave adjective cases unchanged.
- Return counts for every exercise and refinement from one pass over the generated forms, including zero for supported exercises without examples.
- Move cues into the language packs, built from the stored feature keys instead of splitting prompt text. Fall back to the stored text when a key is not recognised.
- Use one formatter and one card face component for preview and study. Test it against every row of the [format table](idle-design-musings.md#prompt-and-answer-formats).

### 8. Study screens

- Give each list and the objective its own address and Back destination.
- Split `StartSession.vue` (1,225 lines) before changing it: home, deck list, filter list, objective and the running session. Do this as a separate commit with no behaviour change.
- Study home: Repeat previous with name, exercises and count, then rows for decks, filters, New learning objective, Stats and suspended cards.
- Deck and filter lists start immediately with ▶ and show counts. Disable rows with no questions.
- New learning objective: searchable deck list, tag pills, word types, exercises, refinements, the Grammar needs review dialog and grouped preview.
- Remove session size and minimum new from Study. Settings owns them.

### 9. Session card and corrections

- Make the whole card one button that flips both ways. Keep the grade row in place and inert on the prompt side.
- Show **Grammar needs review** below the answer, with its space reserved on the prompt.
- Enable the full Grammar section when editing during study.
- After a save, keep vocabulary cards in order with the new wording. Drop remaining grammar questions whose word changed or was cleared, count them separately, and move to the next prompt or the summary. Meaning, tag or source edits drop nothing.
- Extend the repeated-tap browser test to flip back, and to the space reserved for the review action.

### 10. Finish

- Work through the acceptance examples of each affected spec and mark it `current` only when code and examples agree. Specs shared by several steps stay `planned` until the last one lands.
- Update the glossary, demo data and screen overviews. Record the new layout decisions in the [screen review log](design/screen-review-log.md).
- Delete this file, and fold anything still useful from [IDLE design consequences](idle-design-consequences.md) into the specs.

## Order

```text
1 → 2
  → 3 → 4 ─────┐
5 ─────────────┴→ 6 ─┐
    5 → 7 → 8 ───────┴→ 9 → 10
```

- Step 5 has no screens and can run alongside 1 to 4. The formatter in step 7 is also independent of the screens.
- Step 2 can move later without blocking anything.

## Risks

| Risk | Safeguard |
| --- | --- |
| Automatic linking undoes a manual choice or picks the wrong word | Test unlinked, declined, edited and conflicting notes against every background trigger. Never link when a decision still applies. |
| New stored values break replay, backup or filters | Round-trip old, new and mixed histories in both storage adapters before any screen uses them. |
| Creating missing directions duplicates cards or resets progress | Test overlapping starts and compare card IDs, schedules and suspensions before and after. |
| Splitting `StartSession.vue` loses a recovery path | Keep `start-session.test.ts` passing unchanged through the split, then change behaviour. |
| Focus is lost when a control disappears or is disabled | For every new dialog, row and flip, assert focus after success, failure, conflict and cancel, and check dialogs in a real browser. |

## Checks for every step

- Run the affected tests first, then the full suite, lint and build. Add the browser tests for layout or tap changes.
- Try the change in the built app at 390 and 1024 pixels, by keyboard, offline and in both themes.
- Compare the result with the [coding checklist](development/coding-checklist.md) and past [review comments](development/review-comments.md).
