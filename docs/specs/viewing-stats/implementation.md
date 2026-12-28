# Viewing stats: implementation

Status: current. See [behaviour](behaviour.md).

## Boundaries

| Layer | Gains |
| --- | --- |
| `core/stats` | A pure function that takes the included cards, active reviews, scheduler, current time and local day boundaries, and returns the retention counts, maturity counts and forecast. No clock, time zone or storage access. |
| `modules/study` | `StudySnapshot` also returns the active reviews that replay already produces. |
| `modules/stats` | Loading, local day boundaries and `StatsPage.vue`. |
| `app` | The `stats` route at `#/study/stats` (area `study`, title “Stats”, back to `study`), `StatsRoute.ts`, which supplies services, and the link in `StudyPage.vue`. |

Events, storage, settings, backups, the `Scheduler` interface and the FSRS adapter do not change. There are no new dependencies.

## Design

- **One snapshot.** `modules/stats` calls `loadStudySnapshot`, using `matchingCards` before visibility filtering and the same new-card rule and time as Study. `hasStoredCards` distinguishes no cards from no playable cards.
- **Retention.** Group reviews by card in one pass over the active reviews, which replay returns in order of review time, keeping each card's previous review time. Ignore reviews whose card is not included. Return counts and let the page calculate the percentage, so zero measured reviews cannot divide by zero.
- **Maturity.** The interval is `scheduler.dueDate(state)` minus the card's latest active review time. This keeps the scheduling state opaque and works with any scheduler. FSRS sets due dates in exact multiples of 24 hours from the review, so the 21-day boundary is exact across clock changes.
- **Forecast.** The module passes the 7 local midnights that end each day, each built from calendar fields so that clock changes are handled. Core compares ISO strings.
- **Loading and refresh.** A request counter discards stale and unmounted results, as in `DueSummary.vue`. A refresh on `visibilitychange` keeps the figures visible. There is no timer. Focus moves to the new outcome only when the focused element inside the page has gone, so retries, a refresh and a change of outcome share one rule. Unexpected failures go to `reportError`.
- **Bars.** CSS widths inside a table, hidden from assistive technology, using existing colour tokens. No chart library.

## Cost and limits

Opening the page and each return to it cost one full replay. The calculation is linear in cards plus reviews. See the [cost of replay](../scheduling/implementation.md#cost-of-replaying-everything).

## Related documents

- [App navigation](../app-navigation/behaviour.md): the Stats row in areas and pages, and its address.
- [Study session](../study-session/behaviour.md): the link in Where it fits.
- [Scheduling implementation](../scheduling/implementation.md): Stats in “When calculations happen”.
- [Glossary](../../glossary.md): retention, measured review, review forecast, learning and mature.

## Verification

Check the [acceptance examples](behaviour.md#acceptance-examples) alongside the tests below.

| Scenarios | Checks |
| --- | --- |
| Retention, maturity and forecast boundaries | `tests/stats.test.ts`: core rules with fixed times and a stub scheduler for exact boundaries, plus replayed logs for undo and deletion. Day boundaries in a time zone with clock changes. |
| Empty states, retry and refresh | `tests/stats-page.test.ts`: each state, focus after retry, refresh, stale results and unchanged storage. |
| Navigation and accessibility | `tests/app-frame.test.ts`: title, back target and current tab. `tests/study-frame.test.ts`: the link, hidden during a session and its summary. Layout and keyboard use in a browser at 390 × 844 and 1024 × 768. |
| Offline figures | The built PWA in a browser, offline. |
