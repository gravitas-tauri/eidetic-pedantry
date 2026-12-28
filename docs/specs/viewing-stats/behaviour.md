# Viewing stats

Status: current. [Implementation](implementation.md).

## Purpose

I can check how much I remember and how many reviews are coming up. Stats works offline and changes nothing.

## Check my progress

- On Study I choose **View stats**. I see “Loading stats…” while the app reads my history and settings.
- Retention shows how many measured reviews I remembered. For example, 187 of 214 in the last 30 days gives 87%.
- Cards shows how my 180 cards divide into 40 new, 95 learning and 45 mature.
- Upcoming reviews shows today including overdue cards, the next six days and Later. For example, 24, 9, 12, 6, 15, 8 and 11 fall this week and 55 later. New cards are excluded.
- Back returns to Study. Returning to the open Stats window refreshes figures without moving focus or clearing them while loading.

## When figures are missing

- With no cards I can add a note. With only unplayable cards I see “No playable cards are available.”
- Without measured reviews I see “Not enough reviews yet.” instead of a percentage. With only new cards I see “No reviews scheduled yet.” instead of forecast rows.
- A failed read clears the figures and offers Try again. Retry focuses the loading message, then the first heading or message on success, or Try again on failure.

## Reference

### Cards included

All three sections cover the same cards: playable cards across all loaded languages and types. Suspended and buried cards still contribute because hiding a card leaves its schedule and history intact. Reviews of deleted cards are not counted. Undone reviews are not counted.

### Retention

| Rule | Behaviour |
| --- | --- |
| Measured review | A review at least 24 hours after the same card's previous review. A card's first review is never measured. |
| Remembered | Graded Hard, Good or Easy. Again is forgotten. |
| Period | Reviews from exactly 30 × 24 hours ago up to now. The previous review can be older. Reviews dated later than now are left out. |
| Percentage | Remembered ÷ measured, rounded to the nearest whole number. The counts beside it show the exact result. |

### Maturity

Each card is in exactly one group, so the groups add up to the cards included.

| Group | Rule |
| --- | --- |
| New | No active review. |
| Learning | Reviewed, with a current interval under 21 days. |
| Mature | Reviewed, with a current interval of 21 days or more. |

The interval runs from the card's latest review to its due date. Being overdue does not change it. A mature card graded Again returns to learning.

### Forecast

| Rule | Behaviour |
| --- | --- |
| Days | Today and the next 6 days, from local midnight to local midnight, including days of 23 or 25 hours. |
| Today | Every reviewed card due before the next midnight, including overdue cards. |
| Later | Reviewed cards due after the 7 days. |
| Counting | Each reviewed card counts once, at its current due date. The rows add up to learning plus mature. |
| Bars | Lengths are relative to the busiest of the 7 days. A day with 0 shows “0” and no bar. |

### Accessibility and layout

Each section has a heading. Every bar's value is text, and the forecast is a table with day and card-count headers for screen readers. Colour alone carries no meaning. The page fits 390 px without horizontal scrolling.

## Decisions

- **A page under Study.** Study is where the question arises. A fourth tab gives a low-key page too much weight. The link is hidden with the rest of the setup during a session and its summary.
- **Retention leaves out first and same-day reviews.** A first review has no earlier memory to test, and a repeat minutes later tests short-term recall. Counting them would make the figure incomparable with the scheduler's 90% target. A 24-hour gap needs no time zone and no knowledge of the scheduling algorithm. The cost is that a review the next morning, under 24 hours later, is left out.
- **30 days only.** It is long enough to be steady and short enough to reflect current study. A choice of periods is deferred until someone needs it.
- **No comparison with the target.** A figure below 90% could read as failure, and small samples vary widely. The counts let the learner judge the sample.
- **21 days for mature.** This is Anki's convention, so the word means what learners expect. A setting would add a choice that changes nothing about study.
- **The forecast is a minimum.** A card reviewed today can fall due again within the week, and new cards add reviews. Predicting those needs assumptions about future grades and sessions.
- **“Later” has no bar.** It covers an open-ended period, so its length would dwarf the daily bars.

## Acceptance examples

- The example above gives 87%, 187 of 214, 40/95/45 and the eight forecast values. Stored data is unchanged.
- First reviews and gaps under 24 hours are left out. A gap of exactly 24 hours is measured. A review exactly 30 days old is measured, one 1 ms older is not. Undone reviews, reviews of deleted cards and reviews dated after now are not counted.
- An interval of exactly 21 days is mature, 1 ms less is learning. An overdue mature card stays mature. A mature card graded Again is learning. A card whose only review was undone is new.
- A card overdue by 10 days and one due at 23:59 count today. One due at midnight counts tomorrow. One due at the end of day 7 is in Later. Days stay correct across both clock changes.
- All sections include playable cards regardless of stored language and type filters.
- The link, back button and actions work by keyboard. Focus starts on the page title. There is no horizontal scrolling.
- A failed read shows no figures. A retry moves focus as described and shows the figures once it succeeds.
- With no cards, **Add a note** opens Add note.
- Only disconnected form cards remain. Stats shows the empty message.
- With only first reviews, no percentage appears, and Cards and Upcoming reviews are shown.
- With 5 new cards, “5 new”, “0 learning” and “0 mature” appear and no forecast rows.
- Returning after a review in another window updates the figures without a loading message or moving focus. A failed refresh clears figures and offers retry.
- Leaving while loading shows no late result or error.
- Offline, all figures appear without a network connection.
