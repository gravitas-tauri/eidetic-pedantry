# Study sessions: functional specification

Status: planned. Issues: [#77](https://github.com/gravitas-tauri/eidetic-pedantry/issues/77), [#49](https://github.com/gravitas-tauri/eidetic-pedantry/issues/49), [#46](https://github.com/gravitas-tauri/eidetic-pedantry/issues/46), [#47](https://github.com/gravitas-tauri/eidetic-pedantry/issues/47). Design: [implementation](implementation.md).

## Purpose

A learner chooses a manageable number of due cards while continuing to learn new cards. This describes scheduled sessions; drills, filtering, configurable defaults and risk-based ordering are separate work. The proposed terminology and extra-new-card control are open questions below.

## Where it fits

The learner starts on the home page after adding or importing notes. They return there after a session or an empty result. Reviews remain available to scheduling and backup.

```mermaid
flowchart TD
  J1s1[J1.1 See counts] --> J1s2[J1.2 Choose size and start]
  J1s2 --> J1s3[J1.3 Build queue]
  J1s3 --> J1s4[J1.4 Review cards]
  J1s4 --> J1s5[J1.5 See summary]
  J1s5 --> Home[Home or leave app]
  J1s1 -->|Read fails| E1[E1 Load failure]
  J1s3 -->|Read fails| E1
  J1s3 -->|No due; new available| E2[E2 New cards only]
  J1s3 -->|Default exhausted| E3[E3 Learn more new cards]
  E3 --> J1s3
  J1s2 -->|Invalid extra count| E9[E9 Correct extra count]
  E3 -->|Invalid extra count| E9
  E9 --> J1s2
  J1s3 -->|Only future cards| E4[E4 Next due time]
  J1s3 -->|No cards| E5[E5 Add a note]
  J1s4 -->|Save fails| E6[E6 Retry or end]
  E6 --> J1s4
  J1s4 -->|End early| E7[E7 End session]
  J1s4 -->|Leave or reload| E8[E8 Leave]
  E1 --> Home
  E2 --> J1s4
  E4 --> Home
  E5 --> Home
  E6 --> E7
  E7 --> Home
  E8 --> Leave[Leave app]
```

## Journey J1: Review a chosen queue

**Who and when.** A learner has 30 due cards, 5 new cards and no new cards reviewed today. It is 14:00 local time.

**Start.** Home page.

1. **App** shows “30 cards due now” and “5 new cards”.
2. **Person** chooses “20” under “Due cards” and selects “Start session”.
3. **App** reads the latest data and fixes a queue of the 20 most overdue cards followed by the 5 new cards. It shows “Session started with 25 cards.”
4. **Person** reveals each answer and chooses Again, Hard, Good or Easy; **App** saves each review before advancing. Each card appears once, including cards graded Again.
5. **App** shows “Session complete”, “You reviewed 25 of 25 cards.” and the counts for each grade. **Person** selects “Done”.

**End.** Home shows refreshed counts; the 25 saved reviews remain in history.

**Paths that leave this journey:** E1 (steps 1, 3), E9 (step 2), E2–E5 (step 3), E6–E8 (step 4).

## Exception paths

### E1: Data cannot be read

- **Branches from:** J1.1, J1.3. **When:** Loading or preparing the session fails.
- **Path:**
  1. **App** shows “Could not load card counts.” or “Could not start your session. Please try again.” and offers retry; while loading it shows a status and prevents duplicate starts.
  2. **Person** retries.
- **Ends:** J1.1 or J1.3. No session or review is created by the failed attempt.

### E2: Only new cards are available within the default

- **Branches from:** J1.3. **When:** No reviewed card is due and at least one new card is available within today's default.
- **Path:**
  1. **App** starts a queue containing those new cards up to the remaining default.
- **Ends:** J1.4. No review is saved until a grade succeeds.

### E3: The new-card default is exhausted

- **Branches from:** J1.3. **When:** No reviewed card is due, new cards remain and today's default is exhausted.
- **Path:**
  1. **App** starts no session, shows “No cards are due. You have new cards available.” and offers “Learn more new cards”.
  2. **Person** selects “Learn more new cards” and chooses an additional number as proposed in Open questions.
  3. **Person** selects “Start session”.
- **Ends:** J1.3, which reads current data again and follows the applicable path. No summary or review is created by the empty attempt. Invalid input follows E9.

### E4: No due or new cards

- **Branches from:** J1.3. **When:** Cards exist, none are due and none are new.
- **Path:**
  1. **App** starts no session and shows “No cards are due. Next card due: [local date and time].” using the earliest next due time.
- **Ends:** Home; no summary or review is created.

### E5: No cards

- **Branches from:** J1.3. **When:** No cards exist.
- **Path:**
  1. **App** starts no session, shows “Add a note to start studying.” and provides a link to the add-a-note form.
- **Ends:** Home or the add-a-note form; no summary or review is created.

### E6: Review cannot be saved

- **Branches from:** J1.4. **When:** A review fails validation or storage.
- **Path:**
  1. **App** keeps the answer revealed and shows “Could not save your review. Please try again.”
  2. **Person** retries the grade or selects “End session”.
- **Ends:** J1.4 on successful retry or E7 on ending. A failed save adds no review and does not advance or increment the summary.

### E7: End early

- **Branches from:** J1.4. **When:** The person selects “End session” while no grade is being saved.
- **Path:**
  1. **App** returns home without a summary if no card was graded; otherwise it shows “Session ended”, the reviewed and grade counts, and the number not reviewed.
  2. **Person** selects “Done” when a summary is shown.
- **Ends:** Home. Saved grades remain; a revealed but ungraded card adds no review.

### E8: Leave or reload

- **Branches from:** J1.4. **When:** The person leaves the page or reloads.
- **Path:**
  1. **App** discards the in-memory session and shows no summary.
- **Ends:** Outside the session. Successfully saved reviews remain; an ungraded card adds no review.

### E9: Invalid extra count

- **Branches from:** J1.2, E3.3. **When:** The proposed additional-new-card field is blank, negative, fractional or not a safe whole number, or is zero on the E3 path.
- **Path:**
  1. **App** shows “Enter a whole number of additional new cards.” and keeps the entered value; it starts no session.
  2. **Person** corrects the value and selects “Start session”.
- **Ends:** J1.3, or E9 again for invalid input. No review is written.

## Reference

| Rule | Behaviour |
| --- | --- |
| Due and new | A card with no active recorded review is new, not due. A reviewed card is due when its due time has arrived. Home counts due now and all new cards separately. |
| Size | Choose all due (default), 20 or 50. Take at most that many due cards, oldest due first; ties use card ID. New cards follow and do not count towards this size. |
| New cards | By default take up to 10 first-reviewed cards per local calendar day across sessions. Subtract first active reviews already recorded that day, including extra new cards; never reduce the allowance below zero. Order new cards by their initial scheduled time, then card ID. |
| Extra new cards | A person may request extra new cards even while due cards are available. The proposed control and quantity are in Open questions. Only a successful first review consumes the day's count. |
| No review cap | There is no daily cap on reviews of previously reviewed cards. |
| Snapshot | Selection uses one data snapshot and current time at start. The queue is fixed until completion or ending; cards becoming due later and Again cards wait for a later session. A later start reads data afresh. |
| Concurrent changes | Another window can change history after selection; the queue is not rebuilt. Each grade is checked against current stored data. A rejected or failed save follows E6; saved history is never overwritten. |
| Accessibility | Controls have accessible labels, work with a keyboard and fit desktop and mobile widths. Loading and errors are announced; focus moves to the first review and to the summary. |
| Offline | Selection and review use local data and work without a network connection. |

## Decisions

An unbounded default for due cards avoids a hidden review cap; 20 and 50 provide smaller choices. The separate new-card default prevents a backlog from crowding out learning. The default is not an absolute limit: the learner may opt in to more. A fixed queue avoids repeating an Again card and changing the session size midway. Risk-based selection and drills remain outside this issue.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | 20 oldest of 30 due, then 5 new; all 25 grades persist; counts remain distinct. |
| 2 | J1 | All is default; 50 selects at most 50 due; ties use card ID. |
| 3 | J1 | After 100 earlier reviews, another review can be saved; new-card allowance is independent. |
| 4 | J1 | A card becomes due during the session or is graded Again: neither is appended to that queue. |
| 5 | E1 | Read failure shows retry, creates no session and changes no data. |
| 6 | E2 | With 0 due, 4 new and 8 already introduced today, queue contains 2 new cards. |
| 7 | E3 | After 10 new cards today, request more; the fresh session includes the requested available new cards without a summary for the empty attempt. |
| 8 | J1 with extra new | Due cards and requested extra new cards can be started together. |
| 9 | E4 | Earliest future due time is shown; no summary or write. |
| 10 | E5 | Add-a-note action is available; no summary or write. |
| 11 | E6 | Failed grade leaves the card visible and history unchanged; retry saves exactly once. |
| 12 | E7 | Ending with zero grades has no summary; after 8 of 12 it shows 8 reviewed and 4 not reviewed. |
| 13 | E8 | Leaving loses only the queue and summary, not saved reviews. |
| 14 | J1 with concurrent changes | Queue stays fixed; stale or invalid grade is rejected without overwriting history. |
| 15 | J1, E1–E7 | Keyboard, screen reader feedback and desktop/mobile layouts support controls and results. |
| 16 | E9 | Invalid extra counts are explained without starting a session or changing history; a corrected value can be submitted. |

## Open questions

1. **Extra quantity and control:** propose a labelled non-negative safe whole-number field “Additional new cards”, default 0, on the start controls. Its value adds to the remaining default, capped by available new cards. “Learn more new cards” exposes the same field and focuses it, rather than silently starting; propose a positive value to continue from E3. Is this quantity and presentation acceptable?
2. **Glossary:** propose defining a scheduled session as a fixed queue of due and new cards, a session size as the requested due-card count, due as reviewed and due now, and new as having no active recorded review. Replace the review-and-new-card daily limit definition with a new-card default that can be exceeded. Should these definitions be accepted? The shared glossary retains current terminology until agreed.