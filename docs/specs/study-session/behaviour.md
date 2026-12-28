# Study sessions: functional specification

Status: current. [Implementation](implementation.md).

## Purpose

A learner studies a manageable mix of due and new cards. This describes spaced-repetition sessions; drills and
risk-based ordering are separate work.

## Start session

- Start session has the following option:
    1. Repeat last selection
    2. Study a `Review deck`
    3. Study a `Saved filter`
    4. Study a new `Learning objective`

- Opening Review decks, Saved filters or New learning objective moves keyboard focus to the destination heading.
- The session actions are the main focus, with primary and secondary actions visually distinguished.
- A compact, separate section contains editable fields for session size and minimum new cards, with the save icon to their right where space permits.
- Both values are saved when you select “Save session defaults” or successfully start a non-empty session. The icon action to save defaults has an accessible name and is disabled until a value changes.
- A separate Stats section below the session controls shows counts for cards due now, learning and total, and links to detailed stats. Learning follows the [Stats maturity definition](../viewing-stats/behaviour.md#maturity).

### Repeat last selection

- Tapping this directly starts a session with the same criteria as the last session.
- Its centered label stays on one line, with the centered selection name below it and able to wrap.

### Study a `Review deck`

- Tapping this opens the review decks screen, where you can select a deck to study.
- Studying a Review deck will select due or New cards within the selected deck and pick from [
  **recognition**](../../glossary.md#recognition) and [**production**](../../glossary.md#production) cards.

### Study a `Saved filter`

- Tapping this opens the saved filters screen, where you can select a filter to study.
- Saved filters lists named selections. Tap a filter to start immediately against current schedules.

### Study a new `Learning objective`

- Tapping this opens the learning objective screen, where you can create a new learning objective to study.

- New learning objective opens the criteria below.
- Check Save as filter before starting, or save during study, on the summary or on return after ending without grading.
    - Derive an editable name from the material, objectives and refinements in stable order. Reusing equivalent criteria
      preserves the existing name.
    - Saving never grades a card or changes the queue.

### Managing saved filters

- A [**saved filter**](../../glossary.md#saved-filter) remembers criteria only. You can save without starting, or when a
  session starts successfully.
- Edit opens the saved criteria and derives a fresh name when you save.
- Rename changes only the label. Duplicate opens an unsaved copy.
- Back discards the draft and leaves the original intact. Delete removes only the **saved filter**.
- During a save, deletion or retry, the app announces the operation and disables Back and competing edits until it
  finishes.
- Repeat retains the criteria last used for a successful start. Starting a session updates Repeat without retrying a
  failed deletion.
- Equivalent criteria share one entry regardless of order, name or inactive refinements.
    - On a match, the app shows “A filter with these settings already exists. Using ‘French travel verbs’.” where the
      save completes, including during Study, on the summary and at home.
    - The matching name is used and the edited original is removed only after a successful save. A failed write keeps
      the draft for retry.
- On success, lost focus returns to the current study action, summary or session menu.
- If device-local Repeat data cannot be read or saved, the app reports that separately. Logged **saved filters** remain
  usable, and retry affects only the local operation.
    - If recovery reveals unimported local filters, the app offers to import them into the log once.
- Missing decks or tags still restrict the selection until explicitly removed.

### New learning objective

- You can choose source decks and note tags in compact multi-select controls.
    - Any selected deck and every selected tag must match. Empty selections impose no restriction.
    - Each deck supplies its language pair. The screen shows the material count and linked count.
- Recognition and Production are selected initially. Reset restores those choices and clears material filters and
  refinements.
- These choices stay local to Study and are not saved as session defaults.
- Under **What to practise**, you can toggle independent [learning objectives](../../glossary.md#learning-objective).
- [Note form](../../glossary.md#note-form) offers Recognition and Production.
    - With no grammar objectives, these include phrases and unlinked words, including a self-described noun without a
      link.
    - With any grammar objective, note questions apply only to notes linked to any of the selected classes. Each note
      is counted once.
    - A missing individual question never excludes an otherwise matching note from translation practice.

- Nouns offer Gender (the singular definite article), Plural and, where supported, Declension by case including
  case-specific article questions.
- Verbs offer Conjugation by tense with all applicable persons and numbers.
- Adjectives offer Agreement with all genders and numbers. Case and strength apply independently where supported. In a
  mixed German and French session, filtering German adjective agreement by case or strength keeps all French agreement
  questions.
- Applicable refinements appear only under active objectives. A blank refinement includes all variations. The choices
  use each source language’s supported groups. The [inflected forms table](../viewing-inflected-forms/behaviour.md) is
  for reference only.

- A live summary shows qualifying notes or linked classes and matching eligible questions. Preview shows the actual
  prompts grouped by note.
- The session size limits the running queue independently of the total.
- Start is disabled when no objective is selected. The screen distinguishes no matching notes, no eligible cards,
  nothing due and a read failure.
- On failure, the criteria remain in place and the app offers retry without falling back to a broader queue. On a failed
  start, lost focus returns to the retry action.
- A failed defaults save leaves Start unchanged.
- Preview separates reusable [**existing cards**](../../glossary.md#existing-card) from [**missing
  cards**](../../glossary.md#missing-card) to create.
    - Only [**available forms**](../../glossary.md#available-form) qualify for creation. The
      [generation rules](../generating-inflected-forms/behaviour.md) apply to each linked word; unsupported or
      ambiguous forms are omitted.
    - The app [regenerates wording](../choosing-inflected-forms/behaviour.md#r5--regenerate-wording) in Preview and at
      start. It reuses stored answers for a matching active link when the dictionary copy or answer is missing.
    - **Cards** for a different link or an inapplicable grammatical selection are excluded. Preview and filter
      operations never create or change **cards**.
- At start, the app rechecks the objective against current data for one-off, saved and repeated selections.
- The app creates all matching **missing cards** together before applying the size limit. It reuses matching **cards**
  regardless of historical editor choices. Review decks never generates **cards**.
    - A failed batch leaves no partial results. If creation succeeds but a later step fails, Preview refreshes to count
      the committed **cards** as existing. The app offers retry with the same criteria.
- The running [**queue**](../../glossary.md#queue) stays fixed. Selection respects the learning objective, suspension, burial, due
  dates and session limits.
- The overview counts remain independent of the session selection.

## Prompt and answer

- The prompt and answer are the main visual focus. Before reveal, the prompt is shown; after reveal, the answer appears
  above the prompt, with both prominent.
- Recognition prompts with the target expression and answers with its meaning; production prompts with the meaning and
  answers with the target expression.
- For grammatical questions, the word or form is prominent, with person, tense and other grammatical cues below it in
  smaller, dimmer text with readable contrast. Other hints and context are similarly diminished.
- Select the card to reveal its answer. Before reveal, the card is a keyboard-accessible “Reveal answer” control.
    - Focus moves to the answer after reveal; the direction label stays unchanged.
    - The card retains at least the space occupied by the prompt so a second tap at the same position cannot select a
      grade. Revealing or tapping the revealed card writes no review.
- A noun appears with its appropriate definite article on both prompt and answer whenever known, except where it would
  disclose the answer. Articles are not duplicated, and elision is respected.
- For note questions, a bare noun lemma appears as singular unless marked plural or plural-only, including when singular
  and plural look alike. This display default never sets note grammar.
    - A distinct known plural appears in the plural.
    - The original expression is preserved when grammar conflicts or an explicitly requested plural cannot be verified.
      Phrases and unrecognised wording remain intact.
- “Check grammar” appears on prompt and answer without revealing the correction. Edit note explains the conflict, and
  saving a correction refreshes the warning.

Examples:

- Gender shows *___ Zug* and reveals **der Zug** with *masculine* beneath it. The task is to supply the article. French
  elision can hide gender, as in **l’école** with *feminine* beneath it.
- Plural shows **der Zug** and reveals **die Züge**, or **l’école** and **les écoles**. All accepted alternatives
  remain.
- Conjugation shows **aimer** with *je* beneath it, then reveals **aime** above **aimer** and its cue.
- For case-specific article practice, the case and number cue remains visible and the requested article is hidden.
  Stored cues are preserved when the full expression cannot be reconstructed safely.

## Where it fits

- The learner starts on Study, the first page of the app, after adding or importing notes. They return there after a
  session or an empty result.
- The [app navigation](../app-navigation/behaviour.md) spec describes the page frame during a session.
- Each card uses [its note’s deck languages](../choosing-deck-languages/behaviour.md) for its prompt and answer. Reveal
  moves focus to the answer.
- Reviews remain available to scheduling and backup.
- Below the session setup, “View stats” opens [Stats](../viewing-stats/behaviour.md); it is hidden during a session and
  its summary.

```mermaid
flowchart TD
    J1s1[J1.1 See counts] --> J1s2[J1.2 Start session]
    J1s2 --> J1s3[J1.3 Build queue]
    J1s2 -->|Invalid settings| E9[E9 Correct session settings]
    E9 --> J1s2
    J1s1 -->|Invalid saved defaults| E10[E10 Recover defaults]
    E10 --> J1s2
    J1s1 -->|Settings read or recovery fails| E11[E11 Retry settings]
    E11 --> J1s1
    J1s3 --> J1s4[J1.4 Review cards]
    J1s4 -->|Edit note| E12[E12 Correct a note] --> J1s4
    J1s4 -->|Suspend or bury| E13[E13 Skip this card] --> J1s4
    E13 -->|Last card| J1s5
    J1s1 -->|Resume| E14[E14 Resume a card] --> J1s1
    J1s4 --> J1s5[J1.5 See summary]
    J1s5 --> Study[Study or leave app]
    J1s1 -->|Read fails| E1[E1 Load failure]
    J1s3 -->|Read fails| E1
    J1s3 -->|No due ; new available|E2[E2 New cards only]
J1s3 -->|Only future cards|E4[E4 Next due time]
J1s3 -->|No cards|E5[E5 Add a note]
J1s4 -->|Save fails|E6[E6 Retry or end]
E6 --> J1s4
J1s4 -->|End early|E7[E7 End session]
J1s4 -->|Leave or reload|E8[E8 Leave]
E1 --> Study
E2 --> J1s4
E4 --> Study
E5 --> Study
E6 --> E7
E7 --> Study
E8 --> Leave[Leave app]
```

## Journey J1: Review a chosen queue

**Who and when.** A learner has 30 due cards and 5 new cards. It is 14:00 local time.

**Start.** Study.

1. **App** shows “30 cards due now” and “5 new cards”.
2. **Person** selects “Start session”.
3. **App** reads the latest data, selects the 5 most overdue cards and the 5 new cards, and shuffles them into a fixed
   queue. The header shows “Card 1 of 10” and a progress bar. The close icon ends the session.
   On both prompt and answer, a quiet footer shows “Edit note”, “Bury for today”, “Suspend” and “Save filter” or the saved filter name. Each action takes one tap. The footer stays in place on reveal when the content fits. Long content pushes it down so it never covers the answer or grades.
4. **Person** reveals each answer and chooses Again, Hard, Good or Easy; **App** saves each review before advancing and
   moves focus to the next card's “Reveal answer”. Each card appears once, including cards graded Again.
5. **App** shows “Session complete”, “You reviewed 10 of 10 cards.” and the counts for each grade. **Person** selects
   “Done”.

**End.** Study shows refreshed counts; the 10 saved reviews remain in history.

**Paths that leave this journey:** E1 (steps 1, 3), E9 (step 2), E2, E4–E5 (step 3), E6–E8 and E12–E13 (step 4), E14
(step 1).

## Exception paths

### E1: Data cannot be read

- **Branches from:** J1.1, J1.3. **When:** Loading or preparing the session fails.
- **Path:**
    1. **App** shows “Could not load card counts.” or “Could not start your session. Please try again.” and offers
       retry; while loading it shows a status and prevents duplicate starts.
    2. **Person** retries.
- **Ends:** J1.1 or J1.3. No session or review is created by the failed attempt.

### E2: Only new cards are available

- **Branches from:** J1.3. **When:** No reviewed card is due and at least one new card is available.
- **Path:**
    1. **App** starts a queue containing new cards up to the session size.
- **Ends:** J1.4. No review is saved until a grade succeeds.

### E4: No due or new cards

- **Branches from:** J1.3. **When:** Cards exist, none are due and none are new.
- **Path:**
    1. **App** starts no session and shows “No cards are due. Next card due: [local date and time].” using the earliest
       next due time.
- **Ends:** Study; no summary or review is created.

### E5: No cards

- **Branches from:** J1.3. **When:** No cards exist.
- **Path:**
    1. **App** starts no session, shows “Add a note to start studying.” and **Add a note**, which opens Add note in the
       Library.
- **Ends:** Study or Add note; no summary or review is created.

### E6: Review cannot be saved

- **Branches from:** J1.4. **When:** A review fails validation or storage.
- **Path:**
    1. **App** keeps the answer revealed, shows “Could not save your review. Please try again.” and leaves focus on the
       chosen grade. When the clock is the cause, it shows the message
       in [scheduling E2](../scheduling/behaviour.md#e2-the-clock-is-before-this-cards-last-review).
    2. **Person** retries the grade or selects “End session”.
- **Ends:** J1.4 on successful retry or E7 on ending. A failed save adds no review and does not advance or increment the
  summary.

### E7: End early

- **Branches from:** J1.4. **When:** The person selects “End session” while no grade is being saved.
- **Path:**
    1. **App** returns to Study without a summary if no card was graded; otherwise it shows “Session ended”, the
       reviewed and grade counts, and the number not reviewed.
    2. **Person** selects “Done” when a summary is shown.
- **Ends:** Study. Saved grades remain; a revealed but ungraded card adds no review.

### E8: Leave or reload

- **Branches from:** J1.4. **When:** The person leaves the page or reloads.
- **Path:**
    1. **App** discards the in-memory session and shows no summary.
- **Ends:** Outside the session. Successfully saved reviews remain; an ungraded card adds no review.

### E9: Invalid session settings

- **Branches from:** J1.2. **When:** The session size is not a positive whole number, or the minimum new-card count is
  not a whole number between zero and the session size.
- **Path:**
    1. **App** explains which value needs correction and does not start the session or save the invalid settings.
    2. **Person** corrects the values.
- **Ends:** J1.2. No review is written; the previously saved defaults remain unchanged.

### E10: Invalid saved session defaults

- **Branches from:** J1.1. **When:** Saved session defaults can be read but are invalid.
- **Path:**
    1. **App** records the invalid value and an automatic recovery to size 10 and minimum 5 in a separate local settings
       recovery log, and saves those defaults together with the record.
    2. **App** announces “Saved session defaults were invalid and have been reset to 10 and 5.” and permits the person
       to start a session or change the values.
- **Ends:** J1.2. Notes, cards, reviews and unrelated settings remain unchanged.

### E11: Session defaults cannot be loaded or recovered

- **Branches from:** J1.1. **When:** Reading defaults or saving their recovery fails.
- **Path:**
    1. **App** shows “Could not load session settings.” and offers “Try again”; it does not claim a reset succeeded.
    2. **Person** retries.
- **Ends:** J1.1. A failed recovery writes neither the replacement nor its record.

### E12: Correct a note

- **Branches from:** J1.4. **When:** The person chooses “Edit note” before or after revealing the answer.
- **Path:**
    1. **App** opens [note editing](../note-editing/behaviour.md#edit-a-note) in place, without deletion or word
       linking. The same validation, draft, discard and conflict rules apply.
    2. **Person** saves a correction or cancels. Failed loads offer retry or return. Failed saves keep the draft.
- **Ends:** J1.4 at the same position with the prompt or revealed answer still showing. A save updates the note and its
  deck for this card and all queued siblings, keeping the deck fixed.
  Cancellation leaves the session snapshot intact.

### E13: Skip this card

- **Branches from:** J1.4. **When:** The person selects “Bury for today” or “Suspend” before or after revealing the
  answer.
- **Path:**
    1. **App** hides just this card from Study counts and subsequent sessions until the next local midnight for burial,
       or until resumed for suspension. Stats still describes the underlying schedules.
    2. **App** advances without replacement after saving. A failed write preserves the prompt or revealed answer and
       offers retry. An empty selection with hidden cards explains the exclusions.
- **Ends:** J1.4 or J1.5 after the last card. Skipped cards count as unreviewed. Neither E12 nor E13 grades a card or
  changes schedules.

### E14: Resume a card

- **Branches from:** J1.1. **When:** The person opens “Suspended cards” and selects “Resume” beside a prompt.
- **Path:**
    1. **App** clears that suspension and refreshes counts, the live summary and Preview without changing the selected
       criteria or session limits. A failed write leaves the action available for retry.
- **Ends:** J1.1. Ordinary filters and due dates apply.

## Reference

- Counts, next due time and session selection include all loaded languages and playable card types unless narrowed by the learning objective.
  Study excludes suspended and buried cards.
- [Generated questions](../choosing-inflected-forms/behaviour.md#r4--study) show the target language and card type.
- With stored cards but none playable, Study says “No playable cards are available.”

- **Due and new:** A card with no active recorded review is new, not due. A reviewed card is due at its due time or once
  that time has passed. Study counts due now and all new cards separately.
- **Size and selection:** Initially the session size is 10 cards and the minimum new-card count is 5.
    - The person can change these on the start screen or in [Settings](../changing-settings/behaviour.md). Their choices are saved as defaults for future sessions and
      included in backups. Restore retains an existing setting on the device.
    - The app selects up to the minimum number of new cards, then fills remaining places with the most overdue cards and
      any remaining places with additional new cards. It selects no more than the session size or the available cards.
    - Due-time ties use card ID; new cards are selected by initial scheduled time, then card ID.
- **New cards:** There is no daily limit on new cards. Cards introduced in earlier sessions do not reduce the number of
  new cards available for selection.
- **Queue order:** The selected due and new cards are shuffled together. The resulting order can place new
  cards among due cards and need not follow due time; a shuffle does not guarantee either outcome in every session.
- **No review cap:** There is no daily cap on reviews of previously reviewed cards.
- **Snapshot:** Selection uses one data snapshot and current time at start. The queue is fixed until completion or
  ending; cards becoming due later and Again cards wait for a later session. A later start reads data afresh.
- **Concurrent changes:** Another window can change history after selection; the queue is not rebuilt. Each grade is
  checked against current stored data. A rejected or failed save follows E6; saved history is never overwritten.
- **Accessibility:** Controls have accessible labels, work with a keyboard and fit desktop and mobile widths. Loading
  and errors are announced; focus moves to the first review and to the summary.
- **Offline:** Selection and review use local data and work without a network connection.

## Decisions

- The session size keeps a sitting manageable, while the minimum new-card selection prevents a due backlog from crowding
  out learning. There is no daily new-card cap.
- A fixed queue avoids repeating an Again card and changing the session size midway.
- Risk-based selection and drills are separate tasks.
- The local recovery log is not included in backups; see [restore](../restore-backup/behaviour.md) for settings history
  and conflict handling.

## Acceptance scenarios

| #  | Path                       | Expected                                                                                                                                                                                                                                                                                                  |
|----|----------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 1  | J1                         | Select the 5 oldest of 30 due and 5 new, then shuffle all 10 together; all grades persist; counts remain distinct. For German–French recognition, reveal “le professeur” above “der Lehrer”; for production, reveal “der Lehrer” above “le professeur”. Focus the answer. Neither reveal writes a review. |
| 2  | J1                         | With 3 new and at least 7 due, select 3 new and 7 due; ties use card ID.                                                                                                                                                                                                                                  |
| 3  | J1                         | With 3 due and at least 7 new, select 3 due and 7 new; with fewer than 10 cards total, select all.                                                                                                                                                                                                        |
| 4  | J1                         | A card becomes due during the session or is graded Again: neither is appended to that queue.                                                                                                                                                                                                              |
| 5  | E1                         | Read failure shows retry, creates no session and changes no data.                                                                                                                                                                                                                                         |
| 6  | E2                         | With 0 due and 12 new, select 10 new cards, regardless of earlier sessions today.                                                                                                                                                                                                                         |
| 7  | J1                         | After 10 new cards were reviewed today, a later session can include more new cards.                                                                                                                                                                                                                       |
| 9  | E4                         | Earliest future due time is shown; no summary or write.                                                                                                                                                                                                                                                   |
| 10 | E5                         | Add-a-note action is available; no summary or write.                                                                                                                                                                                                                                                      |
| 11 | E6                         | Failed grade leaves the card visible, focus on the chosen grade and history unchanged; retry saves exactly once.                                                                                                                                                                                          |
| 12 | E7                         | Ending with zero grades has no summary; after 8 of 12 it shows 8 reviewed and 4 not reviewed.                                                                                                                                                                                                             |
| 13 | E8                         | Leaving loses only the queue and summary, not saved reviews.                                                                                                                                                                                                                                              |
| 14 | J1 with concurrent changes | Queue stays fixed; stale or invalid grade is rejected without overwriting history.                                                                                                                                                                                                                        |
| 15 | J1, E1–E7                  | Keyboard, screen reader feedback and desktop/mobile layouts support controls and results.                                                                                                                                                                                                                 |
| 16 | E9                         | A minimum exceeding the size, or an invalid numeric value, is explained; no session starts and saved defaults and history remain unchanged.                                                                                                                                                               |
| 17 | E10                        | Invalid saved defaults are recorded and atomically replaced by 10 and 5; a warning appears and studying remains available.                                                                                                                                                                                |
| 18 | E11                        | Failed reads or recovery writes show retry without reporting a successful reset or changing data.                                                                                                                                                                                                         |
| 19 | E12                        | Correct a typo and verify that the deck stays fixed. Check answer focus, grade the card and reveal the corrected sibling. Cancel a second edit and retain the saved text and queue position.                                                                            |
| 20 | E13                        | Bury one card and suspend the last. Zero reviews are saved. Only the buried card returns at local midnight.                                                                                                                                                                                               |
| 21 | E14                        | Resume one suspended card and verify the other stays suspended.                                                                                                                                                                                                                                           |
| 22 | J1                         | Preview two linked verbs offline. Reuse one present form, create one at start and skip a gap. Repeat creates none.                                                                                                                                                                                        |
| 23 | J1                         | Duplicate a **saved filter**, edit the copy, then edit it back to match. Keep the original label and one entry. Delete it and verify **card** history survives.                                                                                                                                           |
| 24 | J1                         | Interrupt generation across two notes. Retry with the same criteria and verify one complete batch.                                                                                                                                                                                                        |
| 25 | J1                         | A note has both directions and a plural. Review decks includes only the two **note cards**. Saving the equivalent objective reuses the same **saved filter**.                                                                                                                                             |
| 26 | E1                         | A start fails after generation. Preview counts the stored **cards**. Retry creates no duplicates.                                                                                                                                                                                                         |
| 27 | J1                         | Local Repeat data is damaged or a write fails. Logged **saved filters** stay usable. Retry preserves a selection repaired in another window without replaying filter edits.                                                                                                                               |
| 28 | J1                         | Tap the card twice in the same place, including a long gender prompt. The answer appears, focus reaches it, and no grade or review is recorded. Keyboard activation also reveals the answer.                                                                                                              |