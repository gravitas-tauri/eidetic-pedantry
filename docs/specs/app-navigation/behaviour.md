# App navigation and page layout: functional specification

Status: current. Design: [implementation](implementation.md). Visual reference: [Figma exports](../../design/figma/).

## Purpose

A learner moves between studying, managing their notes in the Library and looking after their data without hunting through one long page. Every page uses the same frame, so the learner always knows where they are, how to go back, and where the important content starts. The frame gives most of the screen to content, especially on a phone.

Out of scope: visual changes inside each feature beyond the shared frame, new features. The behaviour of each feature stays in its own spec: [study session](../study-session/behaviour.md), [note editing](../note-editing/behaviour.md), [note importing](../note-importing/behaviour.md), [backup](../backup-data/behaviour.md), [restore](../restore-backup/behaviour.md) and [purge](../purge-local-data/behaviour.md).

## Where it fits

The learner opens the app in the [Study area](#areas-and-pages). From there they switch between areas with the tabs, open sub-pages within an area and return with the back button. A study session replaces the tabs until it ends.

```mermaid
flowchart TD
  J1s1["J1.1 Open app: Study"] --> J1s2["J1.2 Library tab"] --> J1s4["J1.4 Edit note"] --> J1s6["J1.6 Back to Library"]
  J1s6 --> J1s7["J1.7 Data tab"]
  J1s4 -->|Unsaved draft| E1["E1 Discard draft?"]
  J1s4 -->|Operation pending| E2["E2 Navigation blocked"]
  J1s1 -->|Storage cannot open| E3["E3 Storage error frame"]
  J2s1["J2.1 Study"] --> J2s2["J2.2 Session: no tabs"] --> J2s4["J2.4 Session complete"] --> J2s5(["J2.5 Tabs return"])
  J2s2 -->|End session| E4["E4 Session ended"]
  J3s1["J3.1 Library"] --> J3s2["J3.2 Delete dialog"] --> J3s4["J3.4 Note deleted"]
  J3s2 -->|Cancel or Escape| E5["E5 Keep note"]
  J3s2 -->|Changed elsewhere or write fails| E6["E6 Delete refused"]
  J1s1 -->|Link to a sub-page| E7["E7 Open sub-page directly"]
```

## Journey J1: Move around the app

**Who and when.** A learner on a phone (390 × 844) with 42 notes wants to fix a typo, then make a backup.

**Start.** The app opens on Study.

1. **App** shows the [header](#frame) with the app icon and "Study", the session setup below it, and the tabs **Study**, **Library** and **Data** at the bottom with **Study** marked as current.
2. **Person** selects the **Library** tab.
3. **App** shows "Library" in the header and **+ Add** at its right. Compact filters show search with an icon and deck, tags and target language as label-and-selection rows. An accessible clear icon is disabled when no filters are active; the matching and total note counts are shown. Manage decks and check links appear together as actions. The compact list has no individual boxes; each row distinguishes the note's target and meaning from its card count and, where available, a linked lexeme identified by an icon, abbreviated word type and gender. Plural forms are not shown. Edit and delete are accessible icon actions. Focus moves to the page title.
4. **Person** selects **Edit** on "der Lehrer".
5. **App** shows "Edit note" in the header, with a back button labelled "Back to Library" where the icon was. **Library** stays marked as the current tab.
6. **Person** corrects the back, selects **Save**, then selects the back button.
7. **App** returns to the Library, where the list shows the saved change.
8. **Person** selects the **Data** tab.
9. **App** shows "Data" in the header with [Settings](../changing-settings/behaviour.md) and four data tools: **Import notes**, **Back up data**, **Restore backup** and **Purge local data**. All five destinations appear as compact, full-width links in one list. Each row shows an icon, one action label, a right arrow and a short description in smaller type. The purge link uses the danger style. For supported target languages, Data also shows [Lexicons](../linking-notes-to-lexemes/behaviour.md#journey-j6-receive-a-lexicon-update) with version, update status, credit and **Check now**.

**End.** The learner is on Data with the corrected note saved. Nothing else changed.

**Paths that leave this journey:** E1 (J1.6, J1.8), E2 (J1.6, J1.8), E3 (J1.1), E7 (J1.1).

## Journey J2: Study without distractions

**Who and when.** A learner with 24 due and 18 new cards studies 20 cards.

**Start.** Study.

1. **Person** selects **Start session**.
2. **App** hides the tabs. The header shows "Card 1 of 20" and a close icon labelled **End session** at its right. A progress bar runs along the bottom edge of the header. The card counts above the session settings are hidden. The card fills the body, labelled "Front".
3. **Person** reviews and grades all 20 cards.
4. **App** shows "Session complete" in the header with the app icon, the session summary in the body, and the tabs again with **Study** current.
5. **Person** selects **Done**.

**End.** Study shows refreshed counts. The 20 reviews are saved.

**Paths that leave this journey:** E4 (J2.3). Leaving or reloading mid-session follows the [study session](../study-session/behaviour.md) spec.

## Journey J3: Delete a note from the list

**Who and when.** A learner with 42 notes no longer wants "die Brille".

**Start.** Library.

1. **Person** selects **Delete** on "die Brille".
2. **App** opens a dialog over the list, titled "Delete note?". It shows the note's target text and meaning and "This deletes the note and its 1 card. Review history is kept in the event log." The card count matches the note: "its 3 cards" for a note with 3 cards. It offers **Cancel** and **Delete note**, and moves focus to **Cancel**.
3. **Person** selects **Delete note**.
4. **App** closes the dialog, removes "die Brille" from the list, shows "41 notes" and announces "Note deleted". Focus moves to the next row's **Edit**, or to "No notes yet." when the list is empty.

**End.** The learner is still in the Library, at the same place in the list. The note and its cards are deleted.

**Paths that leave this journey:** E5 (J3.2), E6 (J3.3).

The edit page's **Delete** opens the same dialog. After deleting from there, the app returns to the Library and announces "Note deleted".

## Exception paths

### E1: Leave with an unsaved draft

- **Branches from:** J1.6, J1.8, and any back button or tab selected on a page with an unsaved draft. **When:** the page has entries that have not been saved.
- **Path:**
  1. **App** asks "Discard your unsaved note?" on Add note, or "Discard your unsaved changes?" on Edit note.
  2. **Person** chooses to stay or to discard.
- **Ends:** On the same page with the draft kept, or at the chosen destination with the draft discarded. Stored data is unchanged.

### E2: Navigation blocked while saving

- **Branches from:** J1.6, J1.8, and any navigation. **When:** a save, deletion, import, restore or purge is in progress.
- **Path:**
  1. **App** stays on the page when the back button, a tab or the browser's Back is selected, and the browser asks before closing or reloading the tab during a save or deletion. During a purge it hides the tabs.
- **Ends:** The step that was blocked, once the operation finishes. The operation completes or fails as described in its own spec.

### E3: Storage cannot open

- **Branches from:** J1.1. **When:** local storage fails to open at start-up.
- **Path:**
  1. **App** shows the storage error with the app icon and "Storage unavailable" in the header and no tabs, because no area can work. The error offers **Purge local data**, as in the [purge spec](../purge-local-data/behaviour.md).
- **Ends:** The storage error, or the purge journey. Nothing is written.

### E4: End a session early

- **Branches from:** J2.3. **When:** the person selects **End session**.
- **Path:**
  1. **App** follows E7 of the [study session](../study-session/behaviour.md) spec. With a summary, the summary page shows the tabs as in J2.4.
- **Ends:** Study, or the summary page. Saved grades remain.

### E5: Keep the note

- **Branches from:** J3.2. **When:** the person selects **Cancel**, presses Escape or selects outside the dialog.
- **Path:**
  1. **App** closes the dialog and returns focus to the **Delete** button that opened it.
- **Ends:** The Library, at the same place in the list. Nothing is deleted.

### E6: Delete refused

- **Branches from:** J3.3. **When:** the note changed or was deleted in another window, or the write fails.
- **Path:**
  1. **App** keeps the dialog open and shows, inside it, "This note changed or was deleted elsewhere. Nothing was deleted." after a conflict, with **Delete note** disabled, or "Could not delete your note. Nothing was deleted. Please try again." after a failed write, with **Delete note** available.
  2. **Person** selects **Cancel**.
  3. **App** closes the dialog. After a failed write, focus returns to the **Delete** that opened it, as in E5. After a conflict, the Library reloads its list and focuses the same note's **Delete**, or the nearest row's **Edit** when the note is gone, or "No notes yet."; the edit page shows its conflict message and **Reload note**, as in the [note editing](../note-editing/behaviour.md) spec, and focuses **Reload note**, because its **Delete note** is disabled.
- **Ends:** The Library or the edit page. Nothing is deleted.

### E7: Open a sub-page directly

- **Branches from:** J1.1. **When:** the app opens at a sub-page's address, from a bookmark or after a reload.
- **Path:**
  1. **App** shows that sub-page with its area's tab marked as current. The back button goes to the page listed in [Areas and pages](#areas-and-pages), not to the previous browser page. An address from before the app had areas opens the matching page, listed in [Addresses](#addresses).
- **Ends:** The sub-page. Nothing is written.

## Reference

Below 768 px, standard text fields, dropdowns and buttons use less vertical space while retaining a minimum height of 44 px. Horizontal spacing and text size stay the same. At 768 px and above, standard controls retain their full spacing.

### Frame

Every page has three parts, in this order.

| Part | Contents | Notes |
| --- | --- | --- |
| Header | One row. On the left, the app icon on area pages, or a back button on sub-pages. Then the page title. On the right, at most one page action, such as **+ Add** or **End session**. | The page title is the page's main heading. It is small (about 20 px), so the header stays one row. |
| Body | The page content. It may start with one line of context, such as "42 notes" or "Target text and meaning are required.", when that tells the person something. | No section label, large title or app name. |
| Tabs | **Study**, **Library**, **Data**, with the current area marked. | Hidden during a session, during a purge and on the storage error. |

The app name never appears in the frame. It remains the installed app's name and part of the browser tab title, such as "Library · Eidetic Pedantry".

### Areas and pages

| Area | Page | Kind | Header title | Back goes to | Header action |
| --- | --- | --- | --- | --- | --- |
| Study | Session setup | area page | Study | – | – |
| Study | Session | session | Card *n* of *m* | – | **End session** |
| Study | Session summary | area page | Session complete / Session ended | – | – |
| Study | [Stats](../viewing-stats/behaviour.md) | sub-page | Stats | Study | – |
| Library | Note list | area page | Library | – | **+ Add** |
| Library | Add note | sub-page | Add note | Library | – |
| Library | [Link words](../linking-notes-to-lexemes/behaviour.md) | sub-page | Link words | Library | – |
| Library | Edit note | sub-page | Edit note | Library | – |
| Library | Delete note | dialog over the list or edit page | Delete note? | – | – |
| Data | Settings | sub-page | Settings | Data | – |
| Data | Data tools | area page | Data | – | – |
| Data | Import notes (choose file, review) | sub-page | Import notes | Data | – |
| Data | Back up data | sub-page | Back up data | Data | – |
| Data | Restore backup | sub-page | Restore backup | Data | – |
| Data | Purge local data | sub-page | Purge local data | Data | – |

### Addresses

| Page | Address | Earlier address that opens it |
| --- | --- | --- |
| Study | `#/` | – |
| Stats | `#/study/stats` | – |
| Library | `#/library` | `#/notes` |
| [Manage decks](../managing-decks/behaviour.md) | `#/library/decks` | – |
| Add note | `#/library/add` | – |
| Link words | `#/library/link-words` | – |
| Edit note | `#/library/<note>/edit` | `#/notes/<note>/edit` |
| Data | `#/data` | – |
| Import notes | `#/data/import` | `#/notes/import` |
| Back up data | `#/data/backup` | `#/backup` |
| Restore backup | `#/data/restore` | `#/restore` |
| Purge local data | `#/data/purge` | `#/purge` |

Any other address opens Study.

### Widths

| Width | Tabs | Body |
| --- | --- | --- |
| Under 768 px | At the bottom of the screen | Full width with side margins |
| 768 px or more | At the right of the header, after any page action | Centred, at most 880 px wide |

### Keyboard and assistive technology

- The tabs are a navigation landmark of links. The current one is marked as the current page.
- After navigating, focus moves to the page title.
- The back button's accessible name is "Back to" followed by the area name, such as "Back to Library".
- The app icon is decorative.
- The delete dialog is modal. It keeps focus inside, closes with Escape and returns focus to the control that opened it.

## Decisions

- **One compact header in place of four heading elements.** The design has an icon, the app name, a section label ("02 / CARDS") and a large page title, using about 190 px of an 844 px phone screen before any content. The section label repeats the current tab, and the app name and the "FLASHCARDS" badge carry no information. The compact header saves about 140 px, enough for one or two more list rows on a phone.
- **No app name in the frame.** The person knows which app they opened. The name stays where the system needs it: the installed app's name and the browser tab title.
- **A back button on every sub-page.** The design mixes Cancel buttons, a "Back to data tools" link and pages with no way back. One back button in the same place on every sub-page is predictable. It goes to a fixed parent, not to browser history, so it behaves the same when a page is opened directly (E7). Forms still keep **Cancel**.
- **Deleting a note uses a dialog.** A dialog keeps the person's place in the list. The design's full delete page loses it. The design's text "removes the card and its study history" is not used, because review history is kept.
- **No tabs during a session.** **End session** is the only way out, which keeps the session calm and avoids leaving by accident. Progress moves into the header, which removes the design's "Study session" row. The card label is "Front" or "Back", without the design's number, which could be mistaken for the card's position.
- **Purge is in Data.** It sits with the other data operations and is the only Data link in the danger style. Restore is not styled as dangerous, unlike in the design, because restoring only adds data and never removes or changes anything.
- **Backup keeps its page.** The design downloads the backup directly from Data. The [backup spec](../backup-data/behaviour.md) needs a page to explain saving through the share sheet and checking the file, so **Back up data** opens a sub-page.
- **"Library" for the list of notes, "note" everywhere else.** The design's "Cards" tab would be wrong once one note has several cards, and "Notes" reads like jottings. Interface text keeps the glossary's "note" (Add note, Edit note, 42 notes, Import notes), so one concept has one word. Each row shows its card count, because studying counts cards while the Library counts notes.
- **Adding a note is a sub-page.** It costs one more selection than a form on the main page, but **+ Add** is always in the Library header. Reconsider if capture feels slow on a phone.
- **Earlier addresses keep working.** Installed apps and bookmarks may hold them, and redirecting costs nothing.
- **Deferred:** settings, a home screen with a summary, and searching and filtering the Library. The design's search field and paging are left out until then.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | Each area page shows the icon, its title and the tabs with the right tab current. Library rows show target text, meaning and card count. Edit note shows "Back to Library" and **Library** current. Back returns to the Library with the saved change. Data shows four tools, with purge in the danger style. A French deck also shows Lexicons. A Spanish deck alone does not. |
| 2 | J1 at 390 px and 1024 px | Under 768 px the tabs are at the bottom. At 1024 px they are in the header and the body is at most 880 px wide. No horizontal scrolling. |
| 3 | J1 by keyboard | Every tab, back button and header action can be reached and activated by keyboard. Focus moves to the page title after each navigation. |
| 4 | J2 | During the session there are no tabs and the header shows "Card *n* of *m*", **End session** and progress. The summary shows the tabs with **Study** current. |
| 5 | J3 | The dialog opens with focus on **Cancel**. Deleting removes one note, keeps its review history, keeps the list position and announces "Note deleted". |
| 6 | J3 from the edit page | The same dialog opens. After deleting, the app is in the Library and announces "Note deleted". |
| 7 | E1 | With a draft, the back button and each tab ask "Discard your unsaved note?". Staying keeps the draft and the page. |
| 8 | E2 | During a pending deletion, from the Library or the edit page, selecting the back button, a tab or browser Back leaves the page unchanged, and a failure is shown in the dialog with **Delete note** available. During a purge there are no tabs. |
| 9 | E3 | The storage error shows no tabs and offers **Purge local data**. |
| 10 | E4 | **End session** after grading 5 cards shows "Session ended" with the tabs. With no cards graded it returns to Study. |
| 11 | E5 | Cancel, Escape and selecting outside all close the dialog, delete nothing and return focus to the opening **Delete**. |
| 12 | E6 | After a conflict the dialog stays open with the conflict message and a disabled **Delete note**. Nothing is deleted. Cancelling focuses the note's **Delete** after the Library reloads, the nearest row's **Edit** when the note was deleted elsewhere, or **Reload note** on the edit page. |
| 13 | E7 | Opening Restore backup directly marks **Data** current, and back goes to Data. `#/notes/<note>/edit` opens Edit note. |
| 14 | All pages | No page shows the app name, a section label or a large page title. The browser tab title is the page title followed by " · Eidetic Pedantry". |
