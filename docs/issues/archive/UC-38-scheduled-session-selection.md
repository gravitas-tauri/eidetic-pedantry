---
id: UC-38
title: Choose cards for a scheduled session
labels: usecase, study
phase: 0
depends-on: UC-24
---

Choose how many due cards to review without a daily review cap, while still learning new cards. This changes the behaviour delivered in #45 and #46; see the proposed [study-session spec](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/study-session.md).

## Behaviour

- Choose all due cards (the default), 20 or 50. Select the most overdue first, then add new cards independently of the chosen size, up to 10 a local day by default.
- Allow the person to start a scheduled session with additional new cards beyond that default. There is no daily limit on reviews.
- Fix the queue at the start; cards becoming due later wait for another session. An Again card does not return to the same session.
- Distinguish due cards from new cards in the home-page counts; a card with no recorded review is new, not due.
- If nothing is due but new cards remain within the default, start with those cards. If the default is exhausted, offer **Learn more new cards**. If no new cards remain, show when the next card is due. If there are no cards, point to the add-a-note form. An empty queue starts no session and shows no summary.
- Support keyboard use, accessible labels and responsive layouts. Preserve saved reviews and handle loading and storage failures without silent data loss.

## Acceptance criteria

- [ ] With 30 due cards, choosing 20 selects the 20 most overdue plus any new cards allowed.
- [ ] More than 100 reviews can be completed in a day, and extra new cards can be started after the default is reached.
- [ ] Due and new counts are distinct; each empty-queue situation gives the appropriate result without a summary.
- [ ] The chosen queue does not change during the session, and an Again card is not repeated in it.
- [ ] Selection and empty states work by keyboard and at desktop and mobile widths.

## Out of scope

- Drills and their empty-state action are covered by UC-39; filters and configurable new-card defaults remain separate work.
- Risk-based catch-up ordering is covered by #55.

## Open questions

- The spec is proposed: should its changed definitions of session, due card, new card and daily limit, and its new definitions of scheduled session and session size, be accepted into the glossary?
- How many additional new cards can the person request, and how should that choice be presented?