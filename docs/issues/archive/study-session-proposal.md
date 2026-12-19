# Study sessions

Historical proposal; the active specification is [study sessions](../../specs/study-session/behaviour.md).

Covers UC-21 (start a session), UC-22 (review a card), [UC-24 (end a session and see the summary)](https://github.com/gravitas-tauri/eidetic-pedantry/issues/49) and the basis for UC-28 (filtered sessions).

Status: **proposed**, except where marked "Today". Written 17 December 2026 against `main` at `5dcaaa9`.

## Terms

Words are used as in the [glossary](../../glossary.md), with these additions and changes. They should be applied to the glossary when this spec is accepted.

| Term | Change | Definition |
| --- | --- | --- |
| Session | Changed (was "a sitting") | A queue of cards, chosen at the start, worked through until it is finished or the person ends it. |
| Scheduled session | New | A session of due cards and new cards. Every grade is recorded. |
| Drill | Changed (was generated cards on one grammar area) | A session of cards the person picks, due or not. Only a day's first Again for a card is recorded. |
| Session size | New | The number of cards the person asks for, not counting new cards in a scheduled session. |
| Session summary | New | The counts shown when a session ends. |
| Review | Unchanged | One card shown, answered and graded, in either kind of session. |
| Review log | Changed | The record of each recorded review. Not every review in a drill is recorded. |
| Due card | Changed | A card with a recorded review whose due date has arrived. A new card is not called due. |
| New card | Changed | A card with no recorded review. |
| Daily limit | Changed | The default number of new cards a day. It no longer limits reviews. |
| Filtered session | Changed | A session of either kind limited by deck, tag, language, card type, grammar category or weak spot. |

"Practice" is not a term: the concept is **drill**.

## What a session is

A session is not tied to a day, and any number can be run in a day. It is not saved.

| | Scheduled session | Drill |
| --- | --- | --- |
| Purpose | Keep what is about to be forgotten | Work intensively on chosen material |
| Cards | Due cards and new cards | Whatever the person picks, due or not |
| Size | All due, or a number | All matches, or a number |
| Grades | Again, Hard, Good, Easy | Again, Good |
| Effect on schedule | Every grade counts | Only Again counts |

## Today

One kind of session exists, on the home page.

- **Start session** builds a queue of due and new cards: reviewed cards first, then new, oldest due first.
- It takes at most 10 new cards and 100 reviews per local calendar day.
- Each card shows its front, then on **Reveal answer** its back and any context, then the four grades.
- Each card appears once. After the last, "Session complete." is shown.
- If the queue is empty, it shows "No cards are available for a session right now." This also happens when the daily limits are used up.
- There is no way to end early. **Start a new session** replaces the queue without asking, and reloading discards it. Saved grades are kept.

## Scheduled sessions

### Choosing cards

- The person chooses how many due cards to include: all (default), 20 or 50.
- The most overdue come first, meaning the oldest due date.
- There is **no daily limit on reviews**.
- New cards are added after the due cards, up to 10 a day by default. They do not count towards the chosen size, so a backlog cannot crowd them out.
- The person can ask for more new cards beyond the 10.

The queue is fixed at the start. Cards that fall due later wait for another session.

### Reviewing

As today. A card graded Again does not return in the same session. It is due again in about 10 minutes and a later session can include it.

## Drills

### Choosing cards

The first version offers all cards, with an optional session size. Filtering by deck, tag, tense or weak spot follows as those features exist (UC-28, which depends on UC-10; tense also needs the grammar work). "All plusquamperfekt forms from a deck" is therefore not possible yet.

Cards are shown in random order, so that repeating a drill does not teach the sequence.

### Grading

- **Good** changes nothing and is not recorded.
- **Again** is recorded, so the card comes back sooner.
- Only the first Again for a card on a given day is recorded. Drilling it repeatedly does not keep raising its difficulty.
- A new card stays new: neither grade is recorded, and it does not use the new-card allowance.

The cost of counting Again is that one slip in a drill has the same lasting effect as in a scheduled session.

## Starting with nothing due

A session needs at least one card in its queue. An empty queue starts no session and shows no session summary.

| Situation | Result of starting a scheduled session |
| --- | --- |
| No due cards, new cards within the daily limit | Starts, with new cards only |
| No due cards, daily limit used up, new cards remain | Does not start. Offers **Learn more new cards** and **Drill** |
| No due cards, no new cards | Does not start. Says when the next card is due and offers **Drill** |
| No cards at all | Does not start. Points to the add-a-note form |

**Learn more new cards** starts a scheduled session with additional new cards.

## Ending a session (UC-24)

A session ends when the last card is graded or the person presses **End session**. Reloading or closing the page ends it with no summary. Saved grades are always kept.

**End session** needs no confirmation. It is disabled while a grade is saving. A card revealed but not graded is not counted. If nothing was graded, it returns to the start with no summary.

While a session is running, the start controls are hidden.

### Summary

| Line | Scheduled session | Drill |
| --- | --- | --- |
| Heading | "Session complete" or "Session ended" | "Drill complete" or "Drill ended" |
| Progress | "You reviewed 8 of 12 cards." | "You drilled 8 of 12 cards." |
| Grades | "Again 1 · Hard 2 · Good 4 · Easy 1" | "Again 2 · Good 6" |
| Ended early | "4 cards were not reviewed." | "4 cards were not drilled." |

- **Done** returns to the start.
- **Drill the Again cards** appears if any were graded Again, and starts a drill with just those.
- The summary stays until the person chooses a button or leaves the page. It is not saved.
- It has no streaks, praise or prompts to continue.

## Failures

If a grade cannot be saved, the card stays revealed with a message, and the person can retry or end the session. See [clock changes](../../specs/clock-changes.md).

## Implementation notes

- A recorded Again from a drill is an ordinary `cardReviewed` event with grade Again, so no new event type is needed.
- Summary counts are kept in the page's memory.
- Because Good in a drill is not recorded, later statistics cannot show drill history.

## Build order

1. End session and summary for scheduled sessions (UC-24).
2. Scheduled session changes: session size, no review limit, more new cards (changes UC-21).
3. Drills over all cards.
4. Filters (UC-28).

## Acceptance criteria

- Choosing 20 with 30 due cards gives the 20 most overdue, plus any new cards allowed.
- More than 100 reviews can be done in a day.
- Good in a drill writes no event and leaves the due date unchanged.
- Two Again grades for one card in one day of drills record one review.
- Drilling a new card leaves it new.
- Ending after 8 of 12 shows 8 done and 4 not done.
- Ending before any grade shows no summary.
- A grade that fails and then succeeds is counted once.
- The controls and summary work by keyboard, and the summary is announced to screen readers.

## Decisions to confirm

The agreed basis is that, in a drill, Again counts and success does not. These details are proposed:

1. Only the first Again per card per day is recorded. - Agreed
2. Drills never affect new cards. - New cards can be included in Drills
3. Session sizes of all, 20 and 50. - Agreed
4. Again cards do not return within a scheduled session. - Agreed

## Changes to the backlog

States checked on 17 December 2026.

| Issue | State | Effect | Action |
| --- | --- | --- | --- |
| UC-24 (#49) | Open | End session and summary | This spec |
| UC-21 (#46) | Closed | The 100-review limit is dropped; 10 new cards becomes a default that can be exceeded; session size is added; an empty queue behaves differently | New issue |
| UC-20 (#45) | Closed | A new card is no longer called due, so "Cards due today" changes | Same new issue |
| UC-28 (#53) | Open | Becomes filtering for drills and scheduled sessions | Update the issue |
| UC-29 (#54) | Open | Covers the new-card default only | Update the issue |
| UC-30 (#55) | Open | Session size already exists; ordering by risk of forgetting remains | Update the issue |

Decision 6 in the [original use cases](../bootstrap/use-cases.md) is superseded by this spec.