# Viewing stats: functional specification

Status: current. Issues: [#58](https://github.com/gravitas-tauri/eidetic-pedantry/issues/58). Design: [implementation](implementation.md).

## Purpose

A learner wants to know whether reviews are working and how much is coming up. One page answers three questions: how much they remember, how far their cards have progressed and how many reviews fall due this week.

The page reports and does not judge. It has no targets, streaks, praise or warnings. [Weak spots](https://github.com/gravitas-tauri/eidetic-pedantry/issues/59), history charts, per-deck figures and changing the target retention are out of scope.

It relates to [study sessions](../study-session/behaviour.md), which create reviews, and [scheduling](../scheduling/behaviour.md), which sets due dates.

## Where it fits

The learner opens Stats from Study and returns with the back button or a tab. Everything works offline and nothing is written.

```mermaid
flowchart TD
  J1s1["J1.1 Study: View stats"] --> J1s2["J1.2 Read data"]
  J1s2 --> J1s3["J1.3 See retention, maturity and forecast"]
  J1s3 --> J1s4["J1.4 Back to Study"] --> Study([Study])
  J1s2 -->|Read fails| E1["E1 Retry"]
  E1 -->|Try again| J1s2
  E1 -->|Leave| Study
  J1s2 -->|No cards| E2["E2 Add a note"] --> Leave([Add note or Study])
  J1s2 -->|No cards match Settings| E3["E3 Adjust settings"] --> Leave2([Settings or Study])
  J1s2 -->|No measurable reviews| E4["E4 No retention yet"] --> J1s3
  J1s2 -->|No reviewed cards| E5["E5 Nothing scheduled"] --> J1s3
  J1s3 -->|Return to the app| E6["E6 Refresh"] --> J1s2
```

## Journey J1: See how study is going

**Who and when.** A learner with 180 cards opens the app on Tuesday 22 December at 14:00. 140 cards have been reviewed. In the last 30 days they graded 214 [measured reviews](#retention), 27 of them Again.

**Start.** Study.

1. **Person** selects “View stats”, below the session setup.
2. **App** opens Stats, moves focus to the page title, shows “Loading stats…” and reads the stored history and settings.
3. **App** shows three sections:
   - **Retention**: “87%” and “You remembered 187 of 214 reviews in the last 30 days.”, with “Counts reviews at least a day after the card's previous one.”
   - **Cards**: “40 new”, “95 learning” and “45 mature”, with “Mature cards have an interval of 21 days or more.”
   - **Upcoming reviews**: a row with a bar and a number for each day: Today 24, Tomorrow 9, Thu 24 Dec 12, Fri 25 Dec 6, Sat 26 Dec 15, Sun 27 Dec 8, Mon 28 Dec 11, and then “Later” 55 without a bar. Below it, “Today includes overdue cards. New cards are not included.”
4. **Person** selects the back button, “Back to Study”.

**End.** The learner is on Study. Nothing is stored or changed.

**Paths that leave this journey:** E1–E5 (step 2), E6 (step 3).

## Exception paths

### E1: Data cannot be read

- **Branches from:** J1.2. **When:** Reading or replaying the stored data fails.
- **Path:**
  1. **App** shows and announces “Could not load stats.” with “Try again”, and shows no figures.
  2. **Person** selects “Try again”. Focus moves to “Loading stats…”, then to the first section heading or message on success, or back to “Try again” on failure.
- **Ends:** J1.2 on retry, or Study when the person leaves. Nothing is written.

### E2: No cards

- **Branches from:** J1.2. **When:** No cards are stored.
- **Path:**
  1. **App** shows “Add a note to start studying.” and **Add a note** in place of the sections.
- **Ends:** Add note, or Study. Nothing is written.

### E3: No cards match Settings

- **Branches from:** J1.2. **When:** Cards are stored, but none match the active languages and card types.
- **Path:**
  1. **App** shows “No cards match your settings.” and **Settings** in place of the sections.
- **Ends:** Settings, or Study. Nothing is written.

### E4: No reviews to measure

- **Branches from:** J1.2. **When:** Cards match, but the last 30 days hold no measured review.
- **Path:**
  1. **App** shows “Not enough reviews yet.” under **Retention**, with no percentage, and the other sections as usual.
- **Ends:** J1.3.

### E5: Nothing scheduled

- **Branches from:** J1.2. **When:** Cards match, but every one is new.
- **Path:**
  1. **App** shows “No reviews scheduled yet.” under **Upcoming reviews**, with no rows, and the card counts as usual.
- **Ends:** J1.3. E4 always applies too.

### E6: Return to the page

- **Branches from:** J1.3. **When:** The person returns to the browser tab or app with Stats open.
- **Path:**
  1. **App** keeps the figures visible while it reads the data again, then replaces them. Focus does not move.
- **Ends:** J1.3 with current figures, or E1–E3 with the figures removed. Changes made in another window, and a new day, appear at this point.

## Reference

### Cards included

All three sections cover the same cards: those matching the active languages and card types in [Settings](../changing-settings/behaviour.md). Suspended and buried cards still contribute because hiding a card leaves its schedule and history intact. Reviews of deleted cards are not counted. Undone reviews are not counted.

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

- **A page under Study.** Study is where the question arises. A fourth tab gives a low-key page too much weight, and Data is for managing files and settings. The link is hidden with the rest of the setup during a session and its summary.
- **Retention leaves out first and same-day reviews.** A first review has no earlier memory to test, and a repeat minutes later tests short-term recall. Counting them would make the figure incomparable with the scheduler's 90% target. A 24-hour gap needs no time zone and no knowledge of the scheduling algorithm. The cost is that a review the next morning, under 24 hours later, is left out.
- **30 days only.** It is long enough to be steady and short enough to reflect current study. A choice of periods is deferred until someone needs it.
- **No comparison with the target.** A figure below 90% could read as failure, and small samples vary widely. The counts let the learner judge the sample.
- **21 days for mature.** This is Anki's convention, so the word means what learners expect. A setting would add a choice that changes nothing about study.
- **The forecast is a minimum.** A card reviewed today can fall due again within the week, and new cards add reviews. Predicting those needs assumptions about future grades and sessions.
- **“Later” has no bar.** It covers an open-ended period, so its length would dwarf the daily bars.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | The example data gives 87%, 187 of 214, 40/95/45 and the eight forecast values. Stored data is unchanged. |
| 2 | J1 retention | First reviews and gaps under 24 hours are left out. A gap of exactly 24 hours is measured. A review exactly 30 days old is measured, one 1 ms older is not. Undone reviews, reviews of deleted cards and reviews dated after now are not counted. |
| 3 | J1 maturity | An interval of exactly 21 days is mature, 1 ms less is learning. An overdue mature card stays mature. A mature card graded Again is learning. A card whose only review was undone is new. |
| 4 | J1 forecast | A card overdue by 10 days and one due at 23:59 count today. One due at midnight counts tomorrow. One due at the end of day 7 is in Later. Days stay correct across both clock changes. |
| 5 | J1 with one language disabled | All three sections leave out its cards, and new plus learning plus mature equals the number matching Settings, including hidden cards. |
| 6 | J1 by keyboard, at 390 px and 1024 px | The link, back button and actions work by keyboard. Focus starts on the page title. There is no horizontal scrolling. |
| 7 | E1 | A failed read shows no figures. A retry moves focus as described and shows the figures once it succeeds. |
| 8 | E2 | With no cards, **Add a note** opens Add note. |
| 9 | E3 | With only German active and only French cards, **Settings** opens Settings. |
| 10 | E4 | With only first reviews, no percentage appears, and Cards and Upcoming reviews are shown. |
| 11 | E5 | With 5 new cards, “5 new”, “0 learning” and “0 mature” appear and no forecast rows. |
| 12 | E6 | Returning after a review in another window updates the figures without a loading message or moving focus. A failed refresh shows E1. |
| 13 | J1 after leaving early | Leaving while loading shows no late result or error. |
| 14 | J1 offline | All figures appear without a network connection. |
