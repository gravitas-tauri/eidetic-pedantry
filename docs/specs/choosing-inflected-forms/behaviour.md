# Choosing inflected forms to practise

Status: current. [Implementation](implementation.md).

## Purpose

A learner [viewing a linked word](../viewing-inflected-forms/behaviour.md) can choose [**inflected forms**](../../glossary.md#inflected-form) for practice offline. Selecting présent and passé composé for *avoir* gives twelve [**cards**](../../glossary.md#card), one for each subject in each [**tense**](../../glossary.md#tense--mood).

## R1 — Select questions

In the Library editor, “View inflected forms” shows a checkbox for each [available question](../generating-inflected-forms/behaviour.md). A verb column checkbox selects or clears the entire **tense** and shows a mixed state for a partial selection. Starting forms and gaps cannot create questions. A missing or mismatched word or [conflicting grammar](../note-editing/behaviour.md#inherited-grammar) prevents new generation. A matching saved copy remains usable offline after removal from the dictionary.

If a restored link lacks its **saved lexeme**, allow clearing and reselecting existing questions under “Saved questions”. Keep new generation unavailable.

Show saved choices already checked and a count of the selection. Closing the table or leaving discards unapplied choices. Editing from Study keeps the word controls hidden.

## R2 — Apply choices together

“Generate cards” creates the selected questions. For existing choices, “Save card choices” applies additions and removals. Disable the action without changes and during a save. Announce how many **cards** were created and return focus to the result. If refreshing the editor fails after saving, keep the confirmation visible and offer a retry that only reloads the link. Changes save independently of the [**note**](../../glossary.md#note) draft. Keep other edits, schedules and the [**review log**](../../glossary.md#review-log) intact.

Recheck the **note**, its [**lexeme link**](../../glossary.md#lexeme-link), [**saved lexeme**](../../glossary.md#saved-lexeme) and saved choices before saving. On conflict save nothing and explain how to reopen the table. On write failure retain the selection for retry. A repeated action cannot create duplicates.

## R3 — Reuse the same question

The **note**, [**card type**](../../glossary.md#card-type), linked [**lexeme**](../../glossary.md#lexeme) and [**feature key**](../../glossary.md#feature-key) identify a generated question. Alternatives share one **card**. Equal answers to different questions have independent schedules. Every **card** follows its **note**’s [**deck**](../../glossary.md#deck) and [language pair](../choosing-deck-languages/behaviour.md).

Clearing a choice stops requesting that question. Reselecting it reuses its identity and history. Unlinking or choosing a different **lexeme** excludes old questions from future sessions. Restoring the original **link** restores its choices. Ordinary edits preserve progress. Use a new **note** for a different word.

## R4 — Study

Only requested questions for the active **link** qualify. [Study preferences](../changing-settings/behaviour.md), suspension and burying still apply. Selecting a question cannot lift a suspension. Identify a question by its language and **card type**, for example “French · Conjugation”. Keep the running queue fixed. Apply the [Study article display rules](../study-session/behaviour.md#prompt-and-answer) to the stored prompt and reveal all its ordered alternatives in the [**target language**](../../glossary.md#target-language). Each question follows [ordinary scheduling](../scheduling/behaviour.md).

## Decisions

Keep the generated wording with the **card** so a dictionary refresh cannot silently replace a learned answer. When the current result differs or disappears, show the stored prompt and alternatives under “Saved questions” with their own selection controls. Regeneration and corrections are separate tasks. Keep selection independent of suspension so a shared question can support more than one source of practice. Separate practice collections can reuse the same **cards** without changing ownership. If two devices independently create the same question, [restore](../restore-backup/behaviour.md) rejects the conflicting merge to protect both histories.

## Acceptance examples

| # | Rules | Given | Expected |
| --- | --- | --- | --- |
| 1 | R1, R2 | Offline, select one subject then both columns for *avoir* | Mixed becomes checked. Twelve new **cards** survive reopening. |
| 2 | R1 | A starting form, missing evidence or conflicting grammar | No new question for that position. Closing the table writes nothing. |
| 3 | R2 | Two windows select overlapping questions, or the word changes | Reject the stale batch in full. An interrupted write leaves all choices available for retry. |
| 4 | R3, R4 | *travail* has two plurals | One prompt reveals *travaux* and *travails*. Two subjects sharing an answer still get separate schedules. |
| 5 | R3, R4 | Grade a question, clear and restore it or unlink and relink | The same schedule returns. A different **lexeme** cannot inherit it. |
| 6 | R2, R4 | A suspended or filtered question is reselected | It stays excluded. Other **cards** and drafts are unchanged. |
| 7 | R1, R3 | A refresh removes a previously selected plural | “Saved questions” retains the answer and allows clearing the choice. |
