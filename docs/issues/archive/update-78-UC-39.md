---
update: #78
base: 4b4c3ceaa0c8b4836eaa596ad05a3a651bd186358ba4166e9285f616acb6d966
title: Drill cards
labels: study, usecase
phase: 2
depends-on: #77
---

Drill existing cards independently of their due dates, including cards graded Again in a session. See the proposed [study-session spec](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/study-session.md).

## Behaviour

- Start a drill over all cards, with an optional session size. Show cards in random order; include new cards without consuming their new-card allowance.
- Offer Again and Good. Good does not change scheduling or write an event. For a previously reviewed card, record only the first drill Again on a local day as an ordinary Again review; subsequent drill Again grades that day do not write another event. Neither grade on a new card is recorded.
- Provide **Drill** in the scheduled-session empty states where the new-card default is exhausted or no new cards remain. Do not start a drill or show a summary for an empty queue.
- A drill ends after the last grade or on **End session** without confirmation. Disable ending while a grade is saving; a revealed but ungraded card is not counted. On a failed save, keep the card revealed and allow retry or ending. Saved reviews remain intact.
- After at least one grade, show **Drill complete** or **Drill ended**, the drilled and total counts, Again and Good counts, and the number not drilled when ended early. **Done** returns to the start. Reloading or leaving discards the session and summary, not saved reviews.
- Offer **Drill the Again cards** on scheduled-session and drill summaries when any cards were graded Again; start a drill containing only those cards. Hide start controls during sessions and summaries. Announce summaries and support keyboard use and focus transitions.

## Acceptance criteria

- [ ] Good in a drill writes no review event and leaves the due date unchanged.
- [ ] Two drill Again grades for a previously reviewed card on one local day record one review; drilling a new card leaves it new and does not use its allowance.
- [ ] Ending after 8 of 12 shows 8 drilled and 4 not drilled; ending before grading shows no summary.
- [ ] A failed save can be retried or ended, and a successful retry is counted once.
- [ ] The Again-card action uses only cards graded Again; summary and controls work by keyboard and the summary is announced.

## Out of scope

- Filtering by deck, tag, language, card type, grammar category or weak spot is covered by #53 and later feature dependencies.
- Drill history and statistics for unrecorded Good grades.

## Open questions

- The spec is proposed: should its changed definitions of drill and review log and its new definition of session summary be accepted into the glossary?
- Does the daily first-Again rule count only drill Again reviews, or also an Again recorded in a scheduled session that day?

