# Study sessions

Status: current. [Implementation](implementation.md).

## Purpose

I can practise a manageable mix of due and new [**cards**](../../glossary.md#card) offline.

## Start studying

On Study I can

- **Repeat previous** using the last successful selection. I see its name, exercises and current count. I cannot repeat an empty selection.
- **Select a deck** and tap its name to start recognition and production immediately.
- **Select a saved filter** and tap its name to start with current schedules.
- Open **New learning objective** to choose material and preview questions first.
- See due, new, learning and total counts, open [Stats](../viewing-stats/behaviour.md) or resume suspended cards.

My [settings](../changing-settings/behaviour.md) supply the session size and minimum new count.

Each [**deck**](../../glossary.md#deck) or [**saved filter**](../../glossary.md#saved-filter) row shows a question count and ▶. Rows with zero questions are disabled.
The lists, New learning objective and Suspended cards have [separate addresses](../app-navigation/behaviour.md). Back returns to Study.

## New learning objective

- I search the **deck** list by name and see language pairs and note counts. I can choose any combination. With none selected I use all decks. I can narrow the results by requiring every selected tag. Selected tags stay visible even when no notes match.
- I see how many notes are identified as nouns, verbs or adjectives. Choosing Nouns alone lets me practise vocabulary just for nouns.
- I start with recognition and production. I can turn either off and add [grammar exercises](../../idle-design-musings.md#learning-objectives) by language and word type.
- With no explicit word types, grammar exercises narrow the whole selection to the types they practise. Without either restriction, phrases and unidentified words qualify for vocabulary.
- **Grammar needs review** explains which words need a decision and why. Hints and tags alone cannot establish word type.
- Blank refinements include all variations. German adjective case and strength filters leave French agreement questions intact. Conjugation includes all supported persons and numbers.
- I see question and note counts and the word types covered. **Preview questions** opens prompts grouped by note. Closing it keeps my choices.
- I can tick **Save as filter** and edit its suggested name before choosing **Start session**.
- Reset clears all restrictions and restores recognition and production. My criteria never change global defaults.
- If nothing qualifies I can change the selection. Start is disabled without a matching question. I can tell whether I chose no exercise, matched no notes, have no eligible questions or have nothing due.

## Card languages

- Each question uses its own [deck languages](../managing-decks/behaviour.md#deck-languages). For German → French, recognition shows *der Lehrer* and reveals *le professeur*. Production reverses them. Each direction has its own schedule.
- I can practise both directions without a language pack. [Grammar](../linking-notes-to-lexemes/behaviour.md#choose-a-word) always follows the language I am learning.
- If the deck is missing or its languages are invalid, I see “Could not load card languages” and can return to Study without grading.

## Review a card

- I see my position and the [prompt](../../idle-design-musings.md#prompt-and-answer-formats). I can flip to the answer and back by tap or keyboard. Focus follows the visible side.
- On the answer I choose Again, Hard, Good or Easy. Each grade saves once before I advance. [Session controls](../../idle-design-musings.md#session-cards) keep flipping separate from grading.
- If saving fails, the answer stays visible with focus on my grade. I can retry or end. A [clock problem](../scheduling/behaviour.md#when-the-clock-moves-back) explains what to check. Failed attempts never count.
- If the note has context, I see it as the last line of the answer.
- I can [**bury**](../../glossary.md#bury) this card until local midnight or [**suspend**](../../glossary.md#suspend) it until I resume it. A successful skip advances without replacement or grading. Failure keeps the same side for retry.
- **Burying** never shortens a **suspension**. Each change is kept in my history with its time, so [**sync**](../syncing-data/behaviour.md#r2--what-travels) can carry it to my other devices.
- Hidden cards are excluded from Study counts and later sessions. Empty results explain exclusions. Stats retains their schedules. In Suspended cards, Resume refreshes counts and preview without changing criteria. A failed resume can be retried.
- I can save the filter during study, on the summary or after ending without grading.

<a id="e12-correct-a-note"></a>

## Correct a note

- I open [Edit note](../note-editing/behaviour.md#edit-a-note) from either side or choose **Grammar needs review** on the answer. I can change the dictionary choice here. Deletion is unavailable during study.
- Cancel returns to the same side and position. A failed load offers retry or return. A failed save keeps the draft.
- Saving follows the [correction rules](../../idle-design-musings.md#correcting-a-note-during-study). For example, clearing *das Haus* keeps both vocabulary directions but skips its remaining gender and plural questions without grades.
- I see the skipped grammar count separately. If the current question became invalid I see the next prompt or the summary.

## Finish

- I see how many cards I reviewed and how many received each grade. Done returns to Study with refreshed counts.
- Ending early after grading shows “Session ended” and the unreviewed count. Ending before grading returns directly to Study.
- Leaving or reloading loses the queue and summary. Saved reviews remain available to [scheduling](../scheduling/behaviour.md) and backup.

## When I cannot start

- With no cards I can add a note. With only future cards I see the earliest local due time. Neither creates a review or summary.
- A failed read or start keeps my criteria and focuses retry. While loading, repeated starts are ignored. No broader selection is substituted.
- Invalid limits must be corrected in Settings. Invalid stored defaults reset to 10 and 5 with a warning and an atomic local recovery record. If reading or recovery fails I can retry. A failed recovery saves neither record nor replacement.

## Managing saved filters

- The suggested name lists material, exercises and refinements in stable order. Saving never grades a card or changes the queue.
- A [**saved filter**](../../glossary.md#saved-filter) remembers criteria only. You can save without starting, or when a
  session starts successfully.
- The … button beside a filter offers Edit, Rename, Duplicate and Delete. Tapping the filter itself starts a session.
- Edit opens the saved criteria and derives a fresh name when you save.
- Rename changes only the label. Duplicate opens an unsaved copy.
- Back discards the draft and leaves the original intact. Delete removes only the **saved filter**.
- During a save, deletion or retry, the app announces the operation and disables Back and competing edits until it
  finishes.
- Repeat retains the criteria last used for a successful start. Starting a session updates Repeat without retrying a
  failed deletion.
- Equivalent criteria share one entry regardless of order, name or inactive refinements.
    - On a match, the app shows “A filter with these settings already exists. Using ‘French travel verbs’.” where the
      save completes, including during a session, on the summary and on return to Study.
    - The matching name is used and the edited original is removed only after a successful save. A failed write keeps
      the draft for retry.
- On success, lost focus returns to the current study action, summary or session menu.
- If device-local Repeat data cannot be read or saved, the app reports that separately. Logged **saved filters** remain
  usable, and retry affects only the local operation.
    - If recovery reveals unimported local filters, the app offers to import them into the log once.
- Missing decks or tags still restrict the selection until explicitly removed.

## Which questions qualify

- Preview and saving filters never create cards. At each start, including Repeat and deck selection, the app checks current data and creates all missing selected directions and supported grammar questions together before applying the size limit.
- A missing [grammar form](#grammar-practice) never excludes an otherwise matching vocabulary question.
- For an older note with recognition only, recognition practice leaves it alone. Selecting production creates that direction once and preserves the recognition schedule, suspension and burial.
- A failed batch leaves no partial cards. If a later step fails, retry reuses committed cards. The preview shows the questions without separating new and existing records.
- German noun Declension offers accusative, dative and genitive in each available number. Gender tests the nominative singular article and Plural asks for the nominative plural.
- Declension shows the starting noun with its article, case and number. Reveal the complete inflected phrase, such as *dem Haus* for *das Haus* with *Dativ* and *Singular*. The article has no separate case exercise.
- A bare noun defaults to singular for display unless plural-only or reliably plural. Respect a supplied article or explicit number hint. When both numbers share a spelling, default to the singular article unless the note specifies plural. Never infer number from the translation. Preserve uncertain wording and all accepted alternatives. Display choices never rewrite saved text.

## Grammar practice

- [Viewing forms](../viewing-inflected-forms/behaviour.md) is read-only. I select exercises in [New learning objective](#new-learning-objective).
- A new [**grammar card**](../../glossary.md#grammar-card) needs a matching dictionary entry and a [reliably generated form](../generating-inflected-forms/behaviour.md#r6--what-happens-when-evidence-is-incomplete). An unresolved conflict blocks creation.
- Study reuses the [same question](../generating-inflected-forms/behaviour.md#r2--what-identifies-a-question) for the active entry, including after restore. A different entry cannot inherit progress. Choosing the original entry again restores its schedules and suspensions.
- Preview and each start refresh the prompt and all accepted answers together using current evidence. Only supported questions for the note’s active dictionary entry qualify. If a spelling or dictionary copy is missing, I can still practise a restored question offline using its stored wording while the same link remains active.
- Gender always asks for the singular, even for plural vocabulary. Preview and study omit Gender if the linked noun lacks a reliable singular form or definite article. Vocabulary remains available. The Gender label implies singular. There is no number cue. I see the meaning on both faces and a blank in place of the article in the prompt and reminder. If the article hides the gender, the answer names it.
- Plural shows the singular noun in the prompt and each accepted plural on reveal. Include the appropriate definite article on each side wherever applicable and reliably known. Show the meaning on both faces. The Plural label supplies the instruction even when only the article changes.
- Refreshing wording preserves the stored card, schedule, suspension and review history.

## Reference

- Counts, next due time and session selection include all loaded languages and playable card types unless narrowed by the learning objective.
  Study excludes suspended and buried cards.
- Generated questions show the target language and card type.
- With stored cards but none playable, Study says “No playable cards are available.”

- **Due and new:** A card with no active recorded review is new, not due. A reviewed card is due at its due time or once
  that time has passed. Study counts due now and all new cards separately.
- **Size and selection:** [Settings](../changing-settings/behaviour.md#reference) supplies the session size and minimum new count.
    - The app selects up to the minimum number of new cards, then fills remaining places with the most overdue cards and
      any remaining places with additional new cards. It selects no more than the session size or the available cards.
    - Due-time ties use card ID; new cards are selected by initial scheduled time, then card ID.
- **New cards:** There is no daily limit on new cards. Cards introduced in earlier sessions do not reduce the number of
  new cards available for selection.
- **Queue order:** The selected due and new cards are shuffled together. The resulting order can place new
  cards among due cards and need not follow due time; a shuffle does not guarantee either outcome in every session.
- **No review cap:** There is no daily cap on reviews of previously reviewed cards.
- **Snapshot:** Selection uses one data snapshot and current time at start. Apart from the skips described above, the order is fixed. Cards becoming due later and Again cards wait for a later session. A later start reads data afresh.
- **Concurrent changes:** Another window can change history after selection; the queue is not rebuilt. Each grade is
  checked against current stored data. A rejected grade leaves the answer visible. Saved history is never overwritten.
- **Accessibility:** Controls have accessible labels, work with a keyboard and fit desktop and mobile widths. Loading
  and errors are announced; focus moves to the first review and to the summary.
- **Offline:** Selection and review use local data and work without a network connection.

## Decisions

- The session size keeps a sitting manageable, while the minimum new-card selection prevents a due backlog from crowding
  out learning. There is no daily new-card cap.
- A fixed order keeps Again cards and newly eligible questions for the next session.
- Risk-based ordering is outside this selection rule.
- The local recovery log is not included in backups; see [restore](../restore-backup/behaviour.md) for settings history
  and conflict handling.

## Acceptance examples

- Mix German → French recognition with German → English production. The prompts are German and English respectively. Both use German grammar. A missing deck or equal languages block grading.
- Start the same objective in two windows. Each eligible question gets one card. Retrying an interrupted start creates no duplicates.
- Switch dictionary entries and then switch back. The original schedule and any suspension survive.
- Refresh *travail* with a second plural. Preview and Study accept both spellings. If both disappear, the original spelling remains on the same schedule.
- Select the 5 oldest of 30 due and 5 new, then shuffle all 10 together; all grades persist; counts remain distinct. For German–French recognition, reveal “le professeur” above “der Lehrer”; for production, reveal “der Lehrer” above “le professeur”. Focus the answer. Neither reveal writes a review.
- With 3 new and at least 7 due, select 3 new and 7 due; ties use card ID.
- With 3 due and at least 7 new, select 3 due and 7 new; with fewer than 10 cards total, select all.
- A card becomes due during the session or is graded Again: neither is appended to that queue.
- Read failure shows retry, creates no session and changes no data.
- With 0 due and 12 new, select 10 new cards, regardless of earlier sessions today.
- After 10 new cards were reviewed today, a later session can include more new cards.
- With only future cards I see the next due time. No summary or write follows.
- With no cards I can open Add a note directly. No summary or write follows.
- Failed grade leaves the card visible, focus on the chosen grade and history unchanged; retry saves exactly once.
- Ending with zero grades has no summary; after 8 of 12 it shows 8 reviewed and 4 not reviewed.
- Leaving loses only the queue and summary, not saved reviews.
- Queue stays fixed; stale or invalid grade is rejected without overwriting history.
- Keyboard, screen reader feedback and desktop/mobile layouts support controls and results.
- In Settings, a minimum exceeding the size, or an invalid numeric value, is explained; no session starts and saved defaults and history remain unchanged.
- Invalid saved defaults are recorded and atomically replaced by 10 and 5; a warning appears and studying remains available.
- Failed reads or recovery writes show retry without reporting a successful reset or changing data.
- Correct a typo and verify that the deck stays fixed. Check answer focus, grade the card and reveal the corrected sibling. Cancel a second edit and retain the saved text and queue position.
- Bury one card and suspend the last. Zero reviews are saved. Only the buried card returns at local midnight.
- Resume one suspended card and verify the other stays suspended.
- Preview two linked verbs offline. Reuse one present form, create one at start and skip a gap. Repeat creates none.
- Duplicate a **saved filter**, edit the copy, then edit it back to match. Keep the original label and one entry. Delete it and verify **card** history survives.
- Interrupt generation across two notes. Retry with the same criteria and verify one complete batch.
- A note has both directions and a plural. Choosing the deck includes only the two **note cards**. Saving the equivalent objective reuses the same **saved filter**.
- A start fails after generation. Preview shows the same questions. Retry creates no duplicates.
- Local Repeat data is damaged or a write fails. Logged **saved filters** stay usable. Retry preserves a selection repaired in another window without replaying filter edits.
- Restore *tour* with an active link but no dictionary copy or reliable article. A supported stored plural remains available offline. Gender is absent from preview and study. Clear the link and only vocabulary remains. Earlier grades survive.
- Choose *la tour* for “tower”. Preview and study show `___ tour` with “tower”. The answer shows *la tour*, the same blank reminder and “tower”.
- Tap the card twice in the same place, including a long gender prompt. The answer appears, then the prompt returns, and no grade or review is recorded. Keyboard activation also reveals the answer.
- Change a meaning on the answer. No question is skipped. Clear the word on its gender question and skip that question and its queued plural only. Earlier grades survive.
- For *l’école*, the prompt shows `___ école` and “school”. The answer adds *Féminin*, which never appears on the prompt.
- Linked *Lehrer* displays as *der Lehrer* in vocabulary. Saved *die Lehrer* or *Lehrer* marked plural displays as *die Lehrer*. In each case Gender shows `___ Lehrer`, with the saved meaning and no number cue and reveals *der Lehrer*.
- With all forms of *Haus* available, Declension offers six questions. Accusative plural still asks for *die Häuser*. The table shows *das Haus* and *die Häuser* in its nominative row.
- Plural shows *der Lehrer* and reveals *die Lehrer*. For *Haus*, Gender shows `___ Haus` and reveals *das Haus*. Plural shows *das Haus* and reveals *die Häuser*. A plural-only noun has no Gender question.
- For the prompt `___ tour`, both faces show *tower* or *turn*. The answer distinguishes *la tour* from *le tour*.
- Choosing Nouns alone excludes unresolved *tour*. Unrestricted vocabulary still includes it. Selecting a matching word makes it eligible next time.
