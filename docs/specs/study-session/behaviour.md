# Study sessions: functional specification

Status: current. [Implementation](implementation.md).

## Purpose

A learner studies a manageable mix of due and new cards. This describes spaced-repetition sessions; drills and risk-based ordering are separate work.

## Start session

Opening Review decks, Saved filters or New learning objective moves keyboard focus to the destination heading.

Review decks is a shortcut for [**recognition**](../../glossary.md#recognition) and [**production**](../../glossary.md#production) across all or selected [**decks**](../../glossary.md#deck). It includes only eligible [**note cards**](../../glossary.md#note-card) in those directions. The equivalent learning objective has the same criteria. New learning objective opens the criteria below. Saved filters lists named selections. Tap a filter or Repeat last selection to start immediately against current schedules. Show Repeat only after a successful non-empty start. Both limits are editable immediately, initially 10 and 5 unless defaults were saved.

Check Save as filter before starting, or save during study, on the summary or on return after ending without grading. Derive an editable name from the material, objectives and refinements in stable order. Reusing equivalent criteria preserves the existing name. Saving never grades a card or changes the queue.

### Managing saved filters

A [**saved filter**](../../glossary.md#saved-filter) remembers criteria only. Save without starting, or save with a successful start. Edit opens those criteria and derives a fresh name on save. Rename changes only the label. Duplicate opens an unsaved copy. Back discards the draft and leaves the original intact. During a save, deletion or retry, announce the operation and disable Back and competing edits until it finishes. Delete removes only the **saved filter**. Repeat retains the criteria last used for a successful start.

Equivalent criteria share one entry regardless of order, name or inactive refinements. On a match, show the notice where the save completes, including during Study, on the summary and at home. Show “A filter with these settings already exists. Using ‘French travel verbs’.” Use the matching name and remove the edited original only on successful save. A failed write keeps the draft for retry. Starting a session updates Repeat without retrying a failed deletion. On success, return lost focus to the current study action, summary or session menu. If device-local Repeat data cannot be read or saved, report that separately. Keep logged **saved filters** usable and retry only the local operation. If recovery reveals unimported local filters, offer to import them into the log once. Missing decks or tags still restrict the selection until explicitly removed.

### New learning objective

Choose source decks and note tags in compact multi-select controls. Any selected deck and every selected tag must match. Empty selections impose no restriction. Each deck supplies its language pair. Show the material count and linked count. Start with Recognition and Production selected. Reset restores those choices and clears material filters and refinements. Keep these choices local to Study and out of saved session defaults.

Under **What to practise**, toggle independent [learning objectives](../../glossary.md#learning-objective) directly. [Note form](../../glossary.md#note-form) offers Recognition and Production. With no grammar objectives, these include phrases and unlinked words. With any grammar objective, the note questions apply only to notes linked to the selected classes. Use the union of classes and count a note once. A self-described noun without a link qualifies for note practice only when no grammar is selected. A missing individual question never excludes an otherwise matching note from translation practice.

- Nouns offer Gender (the singular definite article), Plural and, where supported, Declension by case including case-specific article questions.
- Verbs offer Conjugation by tense with all applicable persons and numbers.
- Adjectives offer Agreement with all genders and numbers. Apply case and strength independently where supported. In a mixed German and French session, filtering German adjective agreement by case or strength keeps all French agreement questions.
- Show applicable refinements only under active objectives. A blank refinement includes all variations. Use each source language’s supported groups. The [inflected forms table](../viewing-inflected-forms/behaviour.md) is for reference only.

Show a live summary of qualifying notes or linked classes and matching eligible questions. Preview the actual prompts grouped by note. The session size limits the running queue, independently of the total. Disable Start when no objective is selected. Distinguish no matching notes, no eligible cards, nothing due and a read failure. Keep the criteria on failure, offer retry and never fall back to a broader queue. On a failed start restore lost focus to the retry action. A failed defaults save leaves Start unchanged.

Preview separates reusable [**existing cards**](../../glossary.md#existing-card) from [**missing cards**](../../glossary.md#missing-card) to create. Only [**available forms**](../../glossary.md#available-form) qualify for creation. Use the [generation rules](../generating-inflected-forms/behaviour.md) for each linked word. Omit unsupported or ambiguous forms from creation. [Regenerate wording](../choosing-inflected-forms/behaviour.md#r5--regenerate-wording) in Preview and at start. Reuse stored answers for a matching active link when the dictionary copy or answer is missing. Exclude **cards** for a different link or an inapplicable grammatical selection. Preview and filter operations never create or change **cards**.

At start, recheck the objective against current data for one-off, saved and repeated selections. Create all matching **missing cards** together before applying the size limit. Reuse matching **cards** regardless of historical editor choices. Review decks never generates **cards**. A failed batch leaves no partial results. If creation succeeds but a later step fails, refresh Preview so it counts the committed **cards** as existing. Offer retry with the same criteria. Keep the running [**queue**](../../glossary.md#queue) fixed. Respect Settings, suspension, burial, due dates and session limits. The overview counts remain independent of the session selection.

## Prompt and answer

The prompt and answer are the main visual focus. Before reveal, show the prompt; after reveal, show the answer above the prompt, with both prominent. Recognition prompts with the target expression and answers with its meaning; production prompts with the meaning and answers with the target expression. For grammatical questions, show the word or form prominently and place person, tense and other grammatical cues below it in smaller, dimmer text with readable contrast. Keep other hints and context similarly diminished. Focus moves to the answer, and the direction label remains unchanged. Present a noun with its appropriate definite article on both prompt and answer whenever known, except where it would disclose the answer. Avoid duplicate articles and respect elision. For note questions, display a bare noun lemma as singular unless marked plural or plural-only, including when singular and plural look alike. This display default never sets note grammar. Use plural for a distinct known plural. Preserve the original expression when the grammar conflicts or an explicitly requested plural cannot be verified. Leave phrases and unrecognised wording intact. Show “Check grammar” on prompt and answer without revealing the correction. Edit note explains the conflict and saving a correction refreshes the warning.
Select the card to reveal its answer. The card is a keyboard-accessible “Reveal answer” control before reveal; focus moves to the answer afterwards. The revealed card retains at least the space occupied by the prompt, so a second tap at the same position cannot select a grade. Revealing or tapping the revealed card writes no review.

The target expression is visually primary. Keep meanings, grammatical labels and context smaller and dimmer with readable contrast. Present a noun with its appropriate definite article on both prompt and answer whenever known, except where it would disclose the answer. Avoid duplicate articles and respect elision. For note questions, display a bare noun lemma as singular unless marked plural or plural-only, including when singular and plural look alike. This display default never sets note grammar. Use plural for a distinct known plural. Preserve the original expression when the grammar conflicts or an explicitly requested plural cannot be verified. Leave phrases and unrecognised wording intact. Show “Check grammar” on prompt and answer without revealing the correction. Edit note explains the conflict and saving a correction refreshes the warning.

- Gender shows *___ Zug* and reveals **der Zug** with *masculine* beneath it. The task is to supply the article. French elision can hide gender, as in **l’école** with *feminine* beneath it.
- Plural shows **der Zug** and reveals **die Züge**, or **l’école** and **les écoles**. Retain all accepted alternatives.
- Conjugation shows **aimer** with *je* beneath it, then reveals **aime** above **aimer** and its cue.
- For case-specific article practice, retain the case and number cue and hide the requested article. Preserve stored cues when the full expression cannot be reconstructed safely.

## Where it fits

The learner starts on Study, the first page of the app, after adding or importing notes. They return there after a session or an empty result. The [app navigation](../app-navigation/behaviour.md) spec describes the page frame during a session. Each card uses [its note’s deck languages](../choosing-deck-languages/behaviour.md) for its prompt and answer. Reveal moves focus to the answer. Reviews remain available to scheduling and backup. Below the session setup, “View stats” opens [Stats](../viewing-stats/behaviour.md); it is hidden during a session and its summary.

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
  J1s3 -->|No due; new available| E2[E2 New cards only]
  J1s3 -->|Only future cards| E4[E4 Next due time]
  J1s3 -->|No cards| E5[E5 Add a note]
  J1s4 -->|Save fails| E6[E6 Retry or end]
  E6 --> J1s4
  J1s4 -->|End early| E7[E7 End session]
  J1s4 -->|Leave or reload| E8[E8 Leave]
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
3. **App** reads the latest data, selects the 5 most overdue cards and the 5 new cards, and shuffles them into a fixed queue. It shows “Session started with 10 cards.”
4. **Person** reveals each answer and chooses Again, Hard, Good or Easy; **App** saves each review before advancing and moves focus to the next card's “Reveal answer”. Each card appears once, including cards graded Again.
5. **App** shows “Session complete”, “You reviewed 10 of 10 cards.” and the counts for each grade. **Person** selects “Done”.

**End.** Study shows refreshed counts; the 10 saved reviews remain in history.

**Paths that leave this journey:** E1 (steps 1, 3), E9 (step 2), E2, E4–E5 (step 3), E6–E8 and E12–E13 (step 4), E14 (step 1).

## Exception paths

### E1: Data cannot be read

- **Branches from:** J1.1, J1.3. **When:** Loading or preparing the session fails.
- **Path:**
  1. **App** shows “Could not load card counts.” or “Could not start your session. Please try again.” and offers retry; while loading it shows a status and prevents duplicate starts.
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
  1. **App** starts no session and shows “No cards are due. Next card due: [local date and time].” using the earliest next due time.
- **Ends:** Study; no summary or review is created.

### E5: No cards

- **Branches from:** J1.3. **When:** No cards exist.
- **Path:**
  1. **App** starts no session, shows “Add a note to start studying.” and **Add a note**, which opens Add note in the Library.
- **Ends:** Study or Add note; no summary or review is created.

### E6: Review cannot be saved

- **Branches from:** J1.4. **When:** A review fails validation or storage.
- **Path:**
  1. **App** keeps the answer revealed, shows “Could not save your review. Please try again.” and leaves focus on the chosen grade. When the clock is the cause, it shows the message in [scheduling E2](../scheduling/behaviour.md#e2-the-clock-is-before-this-cards-last-review).
  2. **Person** retries the grade or selects “End session”.
- **Ends:** J1.4 on successful retry or E7 on ending. A failed save adds no review and does not advance or increment the summary.

### E7: End early

- **Branches from:** J1.4. **When:** The person selects “End session” while no grade is being saved.
- **Path:**
  1. **App** returns to Study without a summary if no card was graded; otherwise it shows “Session ended”, the reviewed and grade counts, and the number not reviewed.
  2. **Person** selects “Done” when a summary is shown.
- **Ends:** Study. Saved grades remain; a revealed but ungraded card adds no review.

### E8: Leave or reload

- **Branches from:** J1.4. **When:** The person leaves the page or reloads.
- **Path:**
  1. **App** discards the in-memory session and shows no summary.
- **Ends:** Outside the session. Successfully saved reviews remain; an ungraded card adds no review.


### E9: Invalid session settings

- **Branches from:** J1.2. **When:** The session size is not a positive whole number, or the minimum new-card count is not a whole number between zero and the session size.
- **Path:**
  1. **App** explains which value needs correction and does not start the session or save the invalid settings.
  2. **Person** corrects the values.
- **Ends:** J1.2. No review is written; the previously saved defaults remain unchanged.

### E10: Invalid saved session defaults

- **Branches from:** J1.1. **When:** Saved session defaults can be read but are invalid.
- **Path:**
  1. **App** records the invalid value and an automatic recovery to size 10 and minimum 5 in a separate local settings recovery log, and saves those defaults together with the record.
  2. **App** announces “Saved session defaults were invalid and have been reset to 10 and 5.” and permits the person to start a session or change the values.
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
  1. **App** opens [note editing](../note-editing/behaviour.md#edit-a-note) in place, without deletion or word linking. The same validation, draft, discard and conflict rules apply.
  2. **Person** saves a correction or cancels. Failed loads offer retry or return. Failed saves keep the draft.
- **Ends:** J1.4 at the same position with the prompt or revealed answer still showing. A save updates the note and its deck for this card and all queued siblings, including moves to a deck created in another window during Study. Cancellation leaves the session snapshot intact.

### E13: Skip this card

- **Branches from:** J1.4. **When:** The person selects “Bury for today” or “Suspend” before or after revealing the answer.
- **Path:**
  1. **App** hides just this card from Study counts and subsequent sessions until the next local midnight for burial, or until resumed for suspension. Stats still describes the underlying schedules.
  2. **App** advances without replacement after saving. A failed write preserves the prompt or revealed answer and offers retry. An empty selection with hidden cards explains the exclusions.
- **Ends:** J1.4 or J1.5 after the last card. Skipped cards count as unreviewed. Neither E12 nor E13 grades a card or changes schedules.

### E14: Resume a card

- **Branches from:** J1.1. **When:** The person opens “Suspended cards” and selects “Resume” beside a prompt.
- **Path:**
  1. **App** clears that suspension and refreshes counts, the live summary and Preview without changing the selected criteria or session limits. A failed write leaves the action available for retry.
- **Ends:** J1.1. Ordinary filters and due dates apply.

## Reference

Counts, next due time and session selection use only cards matching [Settings](../changing-settings/behaviour.md). Study excludes suspended and buried cards. [Generated questions](../choosing-inflected-forms/behaviour.md#r4--study) show the target language and card type. With no cards matching the language and card type filters, Study explains how to adjust Settings.

| Rule | Behaviour |
| --- | --- |
| Due and new | A card with no active recorded review is new, not due. A reviewed card is due at its due time or once that time has passed. Study counts due now and all new cards separately. |
| Size and selection | Initially the session size is 10 cards and the minimum new-card count is 5. The person can change these on the start screen; their choices are saved as defaults for future sessions and included in backups. Restore retains an existing setting on the device. Select up to the minimum number of new cards, then fill remaining places with the most overdue cards; fill any remaining places with additional new cards. Select no more than the session size or the available cards. Due-time ties use card ID; select new cards by initial scheduled time, then card ID. |
| New cards | There is no daily limit on new cards. Cards introduced in earlier sessions do not reduce the number of new cards available for selection. |
| Queue order | Shuffle the selected due and new cards together after selection. The resulting order can place new cards among due cards and need not follow due time; a shuffle does not guarantee either outcome in every session. |
| No review cap | There is no daily cap on reviews of previously reviewed cards. |
| Snapshot | Selection uses one data snapshot and current time at start. The queue is fixed until completion or ending; cards becoming due later and Again cards wait for a later session. A later start reads data afresh. |
| Concurrent changes | Another window can change history after selection; the queue is not rebuilt. Each grade is checked against current stored data. A rejected or failed save follows E6; saved history is never overwritten. |
| Accessibility | Controls have accessible labels, work with a keyboard and fit desktop and mobile widths. Loading and errors are announced; focus moves to the first review and to the summary. |
| Offline | Selection and review use local data and work without a network connection. |

## Decisions

The session size keeps a sitting manageable, while the minimum new-card selection prevents a due backlog from crowding out learning. There is no daily new-card cap. A fixed queue avoids repeating an Again card and changing the session size midway. Risk-based selection and drills are separate tasks. The local recovery log is not included in backups; see [restore](../restore-backup/behaviour.md) for settings history and conflict handling.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | Select the 5 oldest of 30 due and 5 new, then shuffle all 10 together; all grades persist; counts remain distinct. For German–French recognition, reveal “le professeur” above “der Lehrer”; for production, reveal “der Lehrer” above “le professeur”. Focus the answer. Neither reveal writes a review. |
| 2 | J1 | With 3 new and at least 7 due, select 3 new and 7 due; ties use card ID. |
| 3 | J1 | With 3 due and at least 7 new, select 3 due and 7 new; with fewer than 10 cards total, select all. |
| 4 | J1 | A card becomes due during the session or is graded Again: neither is appended to that queue. |
| 5 | E1 | Read failure shows retry, creates no session and changes no data. |
| 6 | E2 | With 0 due and 12 new, select 10 new cards, regardless of earlier sessions today. |
| 7 | J1 | After 10 new cards were reviewed today, a later session can include more new cards. |
| 9 | E4 | Earliest future due time is shown; no summary or write. |
| 10 | E5 | Add-a-note action is available; no summary or write. |
| 11 | E6 | Failed grade leaves the card visible, focus on the chosen grade and history unchanged; retry saves exactly once. |
| 12 | E7 | Ending with zero grades has no summary; after 8 of 12 it shows 8 reviewed and 4 not reviewed. |
| 13 | E8 | Leaving loses only the queue and summary, not saved reviews. |
| 14 | J1 with concurrent changes | Queue stays fixed; stale or invalid grade is rejected without overwriting history. |
| 15 | J1, E1–E7 | Keyboard, screen reader feedback and desktop/mobile layouts support controls and results. |
| 16 | E9 | A minimum exceeding the size, or an invalid numeric value, is explained; no session starts and saved defaults and history remain unchanged. |
| 17 | E10 | Invalid saved defaults are recorded and atomically replaced by 10 and 5; a warning appears and studying remains available. |
| 18 | E11 | Failed reads or recovery writes show retry without reporting a successful reset or changing data. |
| 19 | E12 | Correct a typo and move the note to a matching deck created after the session started. Check answer focus, grade the card and reveal the corrected sibling. Cancel a second edit and retain the saved text and queue position. |
| 20 | E13 | Bury one card and suspend the last. Zero reviews are saved. Only the buried card returns at local midnight. |
| 21 | E14 | Resume one suspended card and verify the other stays suspended. |
| 22 | J1 | Preview two linked verbs offline. Reuse one present form, create one at start and skip a gap. Repeat creates none. |
| 23 | J1 | Duplicate a **saved filter**, edit the copy, then edit it back to match. Keep the original label and one entry. Delete it and verify **card** history survives. |
| 24 | J1 | Interrupt generation across two notes. Retry with the same criteria and verify one complete batch. |
| 25 | J1 | A note has both directions and a plural. Review decks includes only the two **note cards**. Saving the equivalent objective reuses the same **saved filter**. |
| 26 | E1 | A start fails after generation. Preview counts the stored **cards**. Retry creates no duplicates. |
| 27 | J1 | Local Repeat data is damaged or a write fails. Logged **saved filters** stay usable. Retry preserves a selection repaired in another window without replaying filter edits. |
| 28 | J1 | Tap the card twice in the same place, including a long gender prompt. The answer appears, focus reaches it, and no grade or review is recorded. Keyboard activation also reveals the answer. |
