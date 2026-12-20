# Installing and updating Eidetic Pedantry

Status: current. Issues [#8](https://github.com/gravitas-tauri/eidetic-pedantry/issues/8) and [#20](https://github.com/gravitas-tauri/eidetic-pedantry/issues/20). [Implementation](implementation.md)

## Purpose

A learner can open the app offline and choose a convenient time to reload. Installation and updates leave saved notes, cards and review history alone. They provide no backup.

## Where it fits

The learner arrives from the project site or Home Screen and continues to capture or review.

```mermaid
flowchart TD
  J1s1[J1.1 Open site] --> J1s2[J1.2 Cache app] --> J1s3[J1.3 Install and leave] --> J1s4[J1.4 Open offline]
  J1s2 -->|Registration fails| E1[E1 Browser only]
  J1s4 --> J2s1[J2.1 Return online] --> J2s2[J2.2 Offer update] --> J2s3[J2.3 Choose reload] --> J2s4[J2.4 Resume]
  J2s1 -->|Check unavailable| E2[E2 Keep working]
  J2s2 -->|Defer or update elsewhere| E3[E3 Keep draft]
  J2s4 -->|Activation fails| E4[E4 Retry]
```

## Journey J1 — Open offline

**Who and when.** A learner installing on one phone. **Start.** Browser online.

1. **Person** opens the project site.
2. **App** caches the app and its icons.
3. **Person** chooses Add to Home Screen in the browser, closes the app and opens it offline from the icon.
4. **App** opens in standalone view and reads local data.

**End.** Capture and review are available. E1 leaves J1.2.

## Journey J2 — Choose an update

**Who and when.** A learner with one draft and a newer version available. **Start.** Open app.

1. **Person** returns to the app online.
2. **App** checks for an update and shows “A new version is available. Save your work before reloading.” above the page content without moving focus.
3. **Person** saves the draft and selects “Reload to update”.
4. **App** shows “Updating…” and reloads this window once with the new version.

**End.** Saved data remains available. E2 leaves J2.1, E3 leaves J2.2 and E4 leaves J2.4.

## Exception paths

### E1 — Registration fails

- **Branches from** J1.2 on a registration error.
1. **App** shows “Offline support could not be registered. Reload to try again.”
- **Ends** in the browser with local data intact.

### E2 — Check unavailable

- **Branches from** J2.1 while offline or a check fails.
1. **App** keeps the current version usable without interrupting work.
- **Ends** at J2.1 on a later return. No data changes.

### E3 — Defer

- **Branches from** J2.2 while the learner ignores the offer or another window accepts it.
1. **App** keeps the draft and reload button available.
- **Ends** at J2.3. The draft remains unsaved.

### E4 — Update fails

- **Branches from** J2.4 on failure or timeout.
1. **App** shows “The update could not be installed. Please try again.”
- **Ends** at J2.3 with the button available and no data changes.

## Reference

The browser controls installation support and cache retention. Offline launch requires a completed first cache. A reload discards unsaved work. Closing all windows can activate an update on the next launch.

## Decisions

Check on return to support long-lived Home Screen sessions without background polling. Keep the notice in normal page flow to avoid covering controls.

## Acceptance scenarios

| Path | Expected |
| --- | --- |
| J1 | Home Screen launch offline opens capture and review with the cached icons. |
| J2 | Returning offers the new build. Repeated activation reloads once and preserves saved notes. |
| E1 | Registration error leaves online use available. |
| E2 | Failed check preserves edits and allows a later check. |
| E3 | Updating another window leaves this draft intact until explicit reload. |
| E4 | Failed or stalled activation enables another attempt. |
