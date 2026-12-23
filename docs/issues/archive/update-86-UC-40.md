---
update: #86
base: 4235bf16378d7ae3cde0abdfa263ada5946e1d286b38812d268a775a3379c8c8
title: Edit many notes from a file
labels: capture, data, usecase
phase: 2
depends-on: #27, #30, #56
---

Export the current notes to a file, change them in a spreadsheet, and bring the file back to edit the existing notes in one step. Notes keep their IDs and cards, and every change is recorded as an ordinary note edit.

Specify first. Write `docs/specs/note-bulk-editing/behaviour.md` and `implementation.md`, to the [spec guide](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/AGENTS.md), before any code. The behaviour below is the starting point. Importing a note file with **Import notes** (UC-05) is unchanged: it still ignores IDs and adds notes.

## Behaviour

- **Export notes.** On the Export data page (UC-31), offer **Download notes** as CSV or TSV in the app layout, with a UTF-8 byte order mark so that Excel reads accents. It holds the current notes only: no deleted notes, cards, scheduling, decks or history. The page says the file is not a backup, and warns that a spreadsheet may treat a cell starting with `=`, `+`, `-` or `@` as a formula. Values are written as stored. Disable the button, with the reason, when there are no notes.
- **Update notes.** A separate **Update notes** action, not a mode of **Import notes**, reads an app layout file with the same encoding, delimiter, quoting and structural rules as import. A file in the simple layout is a file error, because it has no IDs.
- **Matching.** A row matches the current note with the same `id`. A row whose front, back, context, source and tags equal the note's is unchanged and writes nothing. A changed row writes one `noteEdited` event holding the whole note, as editing one note does. Cards and their schedules are untouched.
- **Problem rows.** A row is a problem row, skipped after confirmation, if its ID matches no current note (including a deleted note), repeats an ID earlier in the file, has a blank front or back, or has a language that is not the note's. The message names the reason. Adding notes is **Import notes**, and changing language is not supported.
- **Update preview.** Before saving, show the number of notes to update, unchanged notes and problem rows. List the first 20 changed notes with each changed field's current value and its new value, and the first 20 problem rows with row number and reason. Offer **Update N notes** (adding ", skip M rows" if there are problem rows) and **Choose another file**. Nothing is saved until confirmed. If no note would change, say so and offer only **Choose another file**.
- **Overwriting.** A row replaces the note as it is now, including any edits made after the export. The update preview shows the current value, so this is visible before confirming.
- **Saving.** Write every edit in one atomic batch with one timestamp. If another window edits or deletes a listed note before the save, save nothing, re-read the file, show the recalculated update preview, and ask for confirmation again. On any other failure keep the file and preview, and allow another attempt. Prevent double submission and block navigation while saving.
- **Result.** "Updated N notes; N unchanged; N problem rows skipped." with a link to the Notes page and **Update another file**.
- Works offline, by keyboard, with the preview and result announced.

## Acceptance criteria

- [ ] A note file exported from the app and updated with no changes writes no events.
- [ ] Changing the front, back, context, source or tags of notes in the exported file updates exactly those notes, with one `noteEdited` event each, and leaves every card and schedule unchanged.
- [ ] Notes imported by **Import notes** are unaffected by this feature, and a changed row in a file given to **Import notes** still adds a new note.
- [ ] Rows with unknown, deleted or repeated IDs, a blank front or back, or another language are listed and skipped after confirmation, and a simple layout file is refused.
- [ ] Each changed note shows its current and new values in the update preview.
- [ ] A conflicting or failed save changes nothing; after a conflict the recalculated preview must be confirmed again.
- [ ] A note edited in the app after the export is overwritten by its row, and the preview showed its current value.
- [ ] A 5,000-note update is saved as one batch.

## Out of scope

- Adding notes, deleting notes by omission, and changing a note's language.
- Editing cards, scheduling or decks.
- Restoring a backup (UC-32) and sync.
- Detecting edits made after the export. That needs a version marker in the file, which is a format change.

## Open questions

- **Overwrite or detect.** The proposal is to overwrite and show current values. The alternative is a per-note version marker in a new file format, so that edits made after the export are reported as conflicts.
- **Page or mode.** The proposal is a separate **Update notes** action, so that **Import notes** keeps adding and ignoring IDs.
- **Name.** The screen before saving an update is not an import preview. What should it be called in the glossary?
- **Where the note file export lives.** The proposal is here, as the first half of this feature, so that UC-31 is only the backup.

