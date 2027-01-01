# App navigation and page layout: implementation notes

Status: current. [Behaviour](behaviour.md).

## Boundaries

For [Settings](behaviour.md#settings), expose data operations, dictionaries and app information with accessible action names and separately referenced descriptions. Keep icons decorative.

Use the shared control height and vertical padding in the phone layout. Check text fields, dropdowns and buttons at 390 px and 820 px, including multiline input and the Study start actions.

Follow the [layer boundaries](../../development/layer-boundaries.md). This is a presentation change: no domain, storage or persisted-data change.

| Layer | Responsibility | Unchanged |
| --- | --- | --- |
| `src/shared/ui` | Design tokens (`tokens.css`), element defaults and shared classes (`base.css`), decorative icons (`AppIcon.vue`), list rows (`ListRow.vue` inside `.rows`), choices (`TogglePills.vue`), the modal `AppDialog.vue` with `ConfirmDialog.vue` built on it, header state shared with pages (`pageHeader.ts`) and a form’s Cancel and Save (`FormHeaderActions.vue`). | – |
| `src/app` | Routes grouped by area with their metadata (`router.ts`), the header and tabs (`AppHeader.vue`), and the Study, Add note and Settings pages. `App.vue` renders the frame and storage error. | Service creation, update prompt, purge coordination |
| `src/modules` | Pages supply body content only. The note-edit module owns note deletion, including `DeleteNoteDialog.vue`. | Feature behaviour, messages, conflict handling and navigation guards |
| `src/core`, `src/infra` | – | Everything |

## Design

- **Frame and return routes.** Route metadata supplies `area`, `title`, parent and optional header `action`. `AppHeader` renders the icon or back link, the title as the only `h1`, the action and the tabs. Add and Edit carry the starting deck ID in `fromDeck`. Check it against the loaded decks or the edited note’s deck. `NoteAddRoute` keys the Add note page by `fromDeck`, so a different starting deck mounts a fresh form and no state carries over. Before that, the page's route update guard applies the same draft and pending-save checks as leaving. Without a starting deck or study question, use the fixed parent. `App.vue` focuses the title or current study card after navigation and sets `document.title`.
- **Form header.** Add note and Edit note set `hideTabs` in their route metadata. `FormHeaderActions` teleports Cancel and Save into the slots either side of the title and sets `form`, which replaces the back link. Before the form loads, or when the note is missing, the back link stays. Save is outside the form and submits it by ID. While a write is pending both controls use `aria-disabled` to keep focus and the form ignores repeated submissions. After a conflict Save is disabled and focus moves to Reload note. The same component serves editing during Study.
- **List rows.** The cue decides the element and name: a page row is a link, and other rows are buttons. Start and choose rows name their action, and dialog rows set `aria-haspopup`. Dialog rows use the visible title as the accessible name and reference any detail separately with `aria-describedby`.
- **Session header.** `App.vue` provides a reactive `PageHeader` (`title`, `session`, `form`). `StartSession` sets `session` while a card is showing and `title` for the summary, and clears both on unmount. While `session` is set the header shows "Card *n* of *m*" and a progress bar and hides the tabs. The **End session** icon button keeps its accessible name and stays in `StartSession`, with its own disabled state, and is teleported into the header's action slot (`#page-header-action`). Without a provided header, as in component tests, the teleport is disabled and the button renders in place.
- **Navigation guards.** Router links participate in draft and pending-write guards. Block navigation during saves, deletion, import, restore and purge; hide tabs during removal and storage errors.
- **Storage error.** `App.vue` shows "Storage unavailable" as the title and hides the tabs while storage cannot open.
- **Dialogs.** `AppDialog` uses the native `<dialog>` and `showModal()`, which provide focus containment, Escape and an inert background, and falls back to the `open` attribute where `showModal` is missing. It focuses the control marked `data-initial-focus` on open, otherwise the title. `ConfirmDialog` marks **Cancel**. On close it restores focus to the opener immediately, before the parent re-renders, unless the opener is gone or disabled, so a parent can then move focus elsewhere. After a conflict the edit page focuses Reload note. `DeleteNoteDialog` deletes through `deleteNote`, keeping the baseline check, and reports busy, conflict and deletion to the edit page. The page blocks leaving while it is busy, with a route guard and a `beforeunload` warning, so a failure stays visible and retryable. The edit page navigates to the starting list with `history.state.notice`. The list announces it in a polite live region and focuses the note count.
- **Addresses.** Edit note has its own `notes` segment, so no record ID can make its path match a deck's. Redirect earlier paths to their destinations, keeping the query; preference and data bookmarks open the corresponding dialog over Settings. Dismissal goes back to the existing Settings entry when it immediately precedes the dialog. Otherwise replace the bookmarked dialog with Settings. Switching directly between dialogs or following a completion link after purge or restore replaces the current dialog entry. The router matches `/library/decks/edit` as a deck. When `DeckPage` finds that deck missing, it emits `missing` with the loaded notes, and `DeckRoute` replaces the address with Edit note if the note `decks` exists. This needs no extra read.
- **Widths.** One breakpoint at 768 px moves the tabs into the header. The bottom tab bar and page padding respect safe-area insets in standalone mode.
- **Prototype.** The [IDLE prototype](../../design/idle/README.md) illustrates the page layout. It is not part of the build.

## Cost and limits

No new dependencies. Card counts for the Library come from one `readCards()` alongside `readNotes()`; the edit page reads the cards once on load for the dialog's count.

## Documents to update

Keep the [study session](../study-session/behaviour.md), [note editing](../note-editing/behaviour.md), [note importing](../note-importing/behaviour.md), [backup](../backup-data/behaviour.md), [restore](../restore-backup/behaviour.md) and [purge](../purge-local-data/behaviour.md) specs consistent with the areas and addresses here.

## Verification

Check the [acceptance examples](behaviour.md#acceptance-examples) alongside the tests below.

| Scenarios | Checks |
| --- | --- |
| Frame, bookmarks and return routes | `tests/app-frame.test.ts`: title, icon or back link, back target, current tab, focus after navigation, redirects, storage error and tab title. Cover originating deck and study question, direct-link fallbacks and data dialogs over Settings. |
| Add note addresses | `tests/note-form-frame.test.ts`: switching starting decks, from a missing deck, with a draft and during a save. `tests/browser/add-note-address.pw.ts`: editing only the hash, including the address restored after staying. |
| Edit note and deck addresses | `tests/deck-page.test.ts`: both records through their address strings, and the shared earlier address with either, both or neither record. `tests/app-frame.test.ts`: redirects from earlier Edit note addresses with the starting deck. |
| Shared controls | `tests/shared-controls.test.ts`: row elements, names and cues, pill state, and dialog focus, Escape and busy state. |
| Note forms | `tests/note-form-frame.test.ts`: Cancel and Save placement, hidden tabs, draft guard, failed and repeated saves, conflict focus, a missing note and editing during Study. |
| Study session | `tests/study-frame.test.ts`: a real session inside the frame, with **End session** in the header, progress, summary with tabs, and ending before any grade. |
| Delete dialog | `tests/note-list-page.test.ts` (announcement and focus), `tests/note-edit-page.test.ts` and `tests/confirm-dialog.test.ts`: dialog focus, Escape, selecting outside, busy state, success, conflict, write failure and the announcement. |
| Draft and pending-write guards | `tests/note-list-page.test.ts` (draft guard and deletion), `tests/note-edit-page.test.ts` (deletion) and `tests/purge-page.test.ts` (purge); cover saves, import and restore as well. |
| Responsive layout and focus | Manual browser check at 390 × 844 and 1024 × 768, including dialog focus after deleting. jsdom has no native dialog, so focus restoration by the browser is checked only in a browser. |
