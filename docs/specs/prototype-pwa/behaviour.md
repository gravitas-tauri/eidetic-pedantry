# Installing and updating Eidetic Pedantry

Status: current. [Implementation](implementation.md).

## Purpose

A learner can open the app offline and choose a convenient time to reload. Installation and updates leave saved notes, cards and review history alone. They provide no backup.

## Open offline

- I open the site online so the app and its icons can be cached. I choose Add to Home Screen in my browser.
- I can then open the icon offline and use my local data for capture and review.
- If registration fails I can keep working online. I see “Offline support could not be registered. Reload to try again.”

## Choose when to update

- When I return online the app checks for updates. A failed check leaves my work alone and can run again on a later visit.
- I see “A new version is available. Save your work before reloading.” above the content without losing focus.
- I can keep editing even if another window updates. When ready I save my draft and choose **Reload to update**.
- I see “Updating…” and this window reloads once. A failed or stalled update leaves my work intact and offers another attempt.

## Reference

The browser controls installation support and cache retention. Offline launch requires a completed first cache. A reload discards unsaved work. Closing all windows can activate an update on the next launch.

## Decisions

Check on return to support long-lived Home Screen sessions without background polling. Keep the notice in normal page flow to avoid covering controls.

## Acceptance examples

- Home Screen launch offline opens capture and review with the cached icons.
- Returning offers the new build. Repeated activation reloads once and preserves saved notes.
- Registration error leaves online use available.
- Failed check preserves edits and allows a later check.
- Updating another window leaves this draft intact until explicit reload.
- Failed or stalled activation enables another attempt.
