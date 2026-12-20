# Note import: functional specification

Status: UC-05 ([#30](https://github.com/gravitas-tauri/eidetic-pedantry/issues/30)) is implemented. See the [implementation notes](implementation.md).

## Scope and principles

Import adds many notes at once from a file on the person's device. It follows [note management](../note-editing/behaviour.md): the same validation, trimming, fixed default-deck language and atomic save as adding one note. After the app shell has been cached it needs no account or network, and the file is read on the device. It uses accessible labels, keyboard-operable controls and clear loading, success and error feedback on desktop and mobile.

Import only adds notes. It never changes or deletes existing notes, cards, scheduling state or the review log. Export, backup and restore, and sync are outside this scope.

## The Import notes page

- Open it at `#/data/import` from **Import notes** on Data. The back button returns to Data.
- The steps are: choose a file, read it, show the import preview, confirm, show the result. Each step has loading and error states.
- The file control accepts any file; the picker suggests `.csv`, `.tsv` and `.txt`. The file extension has no other effect.

## Supported files

A note file is a delimited text file in one of two layouts.

### Text

- **Encoding.** UTF-8, with or without a byte order mark, or UTF-16 (either byte order) with a byte order mark, as Excel writes for "Unicode Text". Any other encoding is a file error that asks the person to save the file as UTF-8. The app does not guess, because French, German, Spanish and Italian text is full of accented letters.
- **Line endings.** LF or CRLF; a final line ending is optional. A bare carriage return outside quotes is a file error.
- **Delimiters.** Comma, tab or semicolon (the default in many European spreadsheet locales). The delimiter is detected by trying them in that order and taking the first that gives a recognised header. It is shown in the import preview and the person can choose another, which re-reads the file.
- **Quoting.** A cell can be wrapped in double quotes. Inside quotes, delimiters and line breaks are kept and a quote is written twice. An unterminated quote, a quote in the middle of an unquoted cell, or text after a closing quote is a file error that names the row.
- **Not supported:** spreadsheet files (`.xlsx`, `.ods`), JSON, Anki exports and pasted text.

### Layouts

The header row is required. The layout is recognised from it.

| | Simple layout | App layout |
| --- | --- | --- |
| Recognised by | A header containing `front` and `back` | A first header cell of `eidetic-notes-v1` |
| Header | Any order; names matched ignoring case and surrounding spaces | Exactly `eidetic-notes-v1,id,schemaVersion,front,back,languageCode,context,source,tags` |
| Delimiters | Comma, tab, semicolon | Comma, tab |
| Used | `front`, `back`, optional `context`, optional `source` | `front`, `back`, `languageCode`, `context`, `source`, `tags` |
| Ignored | Every other column, listed in the import preview | `id`, `schemaVersion` |
| Cell values | Text, trimmed | As the app writes them: `context` and `source` are JSON strings or `null`, `tags` is a JSON array of strings |
| Language | None; the deck language applies | `languageCode` must equal the deck language |

The app layout is what the notes codec writes, described in [file formats](../../file-formats.md). Importing it is not a restore:

- File IDs and schema versions are ignored and every note gets a new ID. Replay rejects a second `noteAdded` for an existing note ID, so reusing file IDs could make the log unreadable once logs are merged.
- Cards, scheduling and history are not in the file. Each note gets a new recognition card.
- Importing an app file on the device it came from adds nothing, because every note is a duplicate note.

Simple layout files have these further rules:

- A repeated column name is a file error, and so is a missing `front` or `back` column.
- A row with fewer cells than the header has its missing cells treated as empty. A row with more is a problem row.

App layout files are machine-written, so any structural fault stops the import as a file error naming the row: a wrong number of cells, a cell that is not valid JSON of the expected kind, or bad quoting. This matches `readNotes()`.

## Rows

A **row** is one record of the file. Numbers match a spreadsheet's, with the header as row 1; a quoted cell with line breaks is still one row.

- A Simple layout row whose cells are all blank is ignored and not counted. A blank app-layout row is a file error under the strict app codec.
- A **problem row** is a row that cannot be imported: blank `front` or `back` after trimming, more cells than the header, or (app layout) a language that is not the deck language.
- A **duplicate note** is a row whose trimmed front and back are equal to an existing note's, or to an earlier row that will be imported. The comparison is case-sensitive and uses Unicode NFC normalisation, so an accent typed as one character matches the same accent written as two. Context and source are not compared. The first row wins.
- A row is never both: problems take precedence.
- Saved text is trimmed but not normalised, as when adding one note. Blank optional fields are left out.

## Language

- If the default deck exists, its language applies.
- If there is no default deck, the person must choose French, German, Spanish or Italian in the import preview before importing. An app layout file whose rows all share one of those languages preselects it. Importing creates the deck, and its language is then fixed.
- Choosing a different language recalculates the import preview without re-reading the file.

## Import preview

After reading the file, and before anything is saved, show:

- The layout and delimiter, and the language (with the choice, if there is no deck).
- How many notes will be added, how many duplicate notes are skipped, how many problem rows are skipped, and which columns are ignored.
- The first 20 problem rows, each with its row number and reason, and the number of any others.

The actions are:

- **Import N notes**, or **Import N notes, skip M rows** when there are problem rows. This means the valid rows are imported and the problem rows skipped. It is disabled until a language is chosen, if one is needed.
- **Choose another file**.

If no notes would be added, say why (no rows, every row a duplicate note, or only problem rows) and offer only **Choose another file**.

Leaving the page saves nothing. A reload discards the file; there is no draft to warn about.

## File errors

A file error stops everything and saves nothing. It states the reason and, where relevant, the row.

- The file cannot be read, or is not in a supported encoding.
- The header is missing or matches neither layout. Show the headers found and the names expected.
- A Simple layout file lacks `front` or `back`, or repeats a column name.
- A quoting fault in either layout, or a structural fault in an app layout file.
- The file has a header but no rows.

## Confirm and save

- Importing saves every note and its recognition card, and the default deck if needed, as one atomic batch. A failure leaves no partial import.
- While saving, prevent duplicate submissions and block navigation.
- Notes keep file order. Cards are new at the recorded import time; session size and selection determine how many reach each session.
- On failure, keep the file and the import preview and offer another attempt. If another window set a different deck language, show the current language, re-read the file and ask the person to check the new import preview before importing.
- Duplicate notes are found when the file is read. A matching note added in another window afterwards is not noticed.

## Result

Report the notes added, duplicate notes skipped and problem rows skipped. Link to the Library with **View notes**, and offer **Import another file**. Announce the result. The imported notes can be edited and deleted like any other.

## Offline, durability and recovery

The rules of [note management](../note-editing/behaviour.md) apply. The file is read locally, offline is not an error, and local persistence is not a backup.

## Acceptance scenarios

1. A Simple layout file with quoted commas, quotes and line breaks adds one note and one recognition card per valid row, in file order, in one batch. `context` and `source` are optional and extra columns are listed as ignored.
2. Comma, tab and semicolon files are each detected. Choosing another delimiter re-reads the file.
3. UTF-8 with and without a byte order mark, and UTF-16 with one, import accented text correctly. A Windows-1252 file is a file error and saves nothing.
4. A file with no header, an unrecognised header, a missing `front`, a repeated column name or an unterminated quote is a file error and saves nothing.
5. A file with blank-front rows lists them by spreadsheet row number. Confirming imports the valid rows. Leaving the page imports nothing.
6. Rows matching an existing note or an earlier row are skipped and counted. Importing the same file twice adds nothing the second time.
7. A file written by the app's notes codec imports as new notes with their tags and language, and with new IDs. Imported on the same device, it adds nothing. A structural fault in it is a file error.
8. With no default deck, importing requires a language. Afterwards the language is fixed.
9. A failed or conflicting save changes nothing and keeps the file. After a language conflict the preview is recalculated and the person confirms again.
10. A 5,000-row file imports as one batch.
11. The import preview and result are announced, and every control works by keyboard.

## Glossary

Terms added to the [glossary](../../glossary.md); existing terms are used as defined.

| Term | Change | Definition |
| --- | --- | --- |
| Note file | New | A CSV, TSV or semicolon-delimited text file of notes, in either layout. |
| Simple layout | New | A note file with a header containing `front` and `back`, and optionally `context` and `source`. |
| App layout | New | The note file layout the app's notes codec writes, headed `eidetic-notes-v1`. |
| File error | New | A fault that stops an import and saves nothing. |
| Row | New | One record of a note file, numbered as in a spreadsheet with the header as row 1. |
| Problem row | New | A row that cannot be imported and is skipped after confirmation. |
| Duplicate note | New | A row whose trimmed, Unicode NFC-normalised front and back match an existing note or an earlier row that will be imported, case-sensitively. |
| Import preview | New | What the person sees after a file is read and before anything is saved. |
