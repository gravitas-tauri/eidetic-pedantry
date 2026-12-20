# App navigation and page layout: implementation notes

Status: planned. Design for [#96](behaviour.md).

## Boundaries

Follow the [project structure](../../PROJECT_STRUCTURE.md). This is a presentation change: no domain, storage or persisted-data change.

| Layer | Responsibility | Unchanged |
| --- | --- | --- |
| `src/shared/ui` | Design tokens (colour, type, spacing, radii) and feature-agnostic pieces: page frame, header, tab bar, back button, modal dialog. | – |
| `src/app` | Routes grouped by area, each with its area, title, kind and back target from [Areas and pages](behaviour.md#areas-and-pages). The frame reads these from the current route. The storage error and purge entry stay available without `Services`. | Service creation, update prompt, purge coordination |
| `src/modules` | Pages supply body content and, where needed, a header action. Note deletion moves from `window.confirm` to the shared dialog. | Feature behaviour, messages, conflict handling and navigation guards |
| `src/core`, `src/infra` | – | Everything |

## Design

- **Prototype first.** Build static HTML and CSS screens in `docs/design/prototype/`, using the [Figma exports](../../design/figma/) as a guide and these rules for the frame. Agree the look there before changing Vue code. Promote the prototype's tokens and frame CSS into `src/shared/ui`.
- **J1, E7.** Route metadata, not each page, decides the header title, area, icon or back button, and back target. The back button navigates to its route's fixed parent. Focus moves to the header title after each navigation, as the purge page does today.
- **J1, E1, E2.** The back button and tabs are ordinary router links, so the existing `beforeRouteLeave` guards and pending-operation guards apply to them unchanged. Disable them while a guard reports a pending operation.
- **J2, E4.** A route-level `session` kind hides the tabs and gives the header to the session's progress and **End session**.
- **J3, E5, E6.** A shared modal dialog based on the native `<dialog>` element with `showModal()`, which provides focus containment, Escape and inert background. Restore focus to the opener on close. Deletion keeps `deleteNote`'s baseline check.
- **E3.** The storage error renders the frame without tabs.
- **Widths.** One CSS breakpoint at 768 px moves the tabs into the header. Respect safe-area insets for the bottom tab bar in standalone mode.

## Cost and limits

No new dependencies. The prototype is static files served locally, for example with `npx vite docs/design/prototype`, and is not part of the build.

## Documents to update

- When implemented: replace "Home" with Study or Data in the [study session](../study-session/behaviour.md), [backup](../backup-data/behaviour.md), [restore](../restore-backup/behaviour.md), [purge](../purge-local-data/behaviour.md) and [note importing](../note-importing/behaviour.md) specs, and move deletion confirmation in [note editing](../note-editing/behaviour.md) to the dialog.
- Rename the Notes page to the Library in the [note editing](../note-editing/behaviour.md) and [note importing](../note-importing/behaviour.md) specs.

## Verification

Numbers refer to the [acceptance scenarios](behaviour.md#acceptance-scenarios).

| Scenarios | Checks |
| --- | --- |
| 1, 13, 14 | Component tests for the frame driven by route metadata: title, icon or back button, back target and current tab for every route. |
| 3, 5, 6, 11, 12 | Component tests for the delete dialog: initial focus, Escape, cancel, focus return, success, conflict and write failure. Keyboard check in a browser. |
| 4, 10 | Study session tests assert the tabs are absent during a session and present on the summary. |
| 7, 8 | Router tests that the back button and tabs respect the draft guard and pending-operation blocking. |
| 2, 9 | Manual browser check at 390 px and 1024 px, including standalone mode and the storage error. |
