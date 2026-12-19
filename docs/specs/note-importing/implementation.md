# Note import: implementation notes

Status: implemented. This is a companion to the [functional specification](behaviour.md).

## Boundaries

| Layer | Addition |
| --- | --- |
| `src/infra/importExport` | Decoding, delimited parsing and layout reading, as pure functions over bytes and strings |
| `src/modules/note-import` | The page, its state, and the pure planning of an import |
| `src/modules/capture` | A batch function that saves many notes in one append |
| `src/app` | The `#/notes/import` route and links from the home and Notes pages |

`core` does not change. The `Storage` port already has `appendEvents`, which validates and writes any batch in one transaction, so no new storage method is needed.

## Reading a file

- `decodeNoteFile(bytes)` looks for a UTF-8 or UTF-16 byte order mark, decodes with `TextDecoder` in fatal mode, strips the mark, and rejects text containing NUL, which means an unmarked UTF-16 file.
- `parseRows` in `csv.ts` is an exported parser accepting comma, tab or semicolon, with strict syntax and row-numbered errors. `writeNotes` and `readNotes` retain their signatures and the two-value `NoteDelimiter`.
- `readNoteFile(text, delimiter?)` tries comma, tab and semicolon in order unless a delimiter is given. It returns the layout, delimiter, ignored columns and rows, each with its row number and either its fields or a problem reason.
- For the app layout it calls `readNotes()` for structure and maps its errors to file errors, so the format is read in one place. Rows are then checked as content, not structure. That layout is recognised only with comma or tab.
- For the Simple layout it matches headers ignoring case and spaces, pads short rows and marks long rows as problems.

## Planning an import

`planImport(rows, existingNotes, language)` is pure, with no storage or clock:

- It marks problem rows, then duplicate notes, using a `Set` keyed on the NFC-normalised, trimmed front and back, seeded from the existing notes.
- It returns the notes to add, the duplicate count and the problem list.
- It is recalculated when the person changes language, without re-reading the file.

The existing notes come from one `Storage.readNotes()` call when the file is read.

## Saving

`addNotes(inputs, services)` in `capture` saves a batch; `addNote` calls it with one input so that there is one event-building path:

1. Read the log once and replay it once, to find the default deck and the latest timestamp.
2. Reject the batch if the deck exists with a different language, as `addNote` does.
3. Choose one timestamp, later than the observed maximum if necessary. Replay orders by timestamp then event ID.
4. Generate every event ID up front, sort them, and assign them in order: `deckChanged` if needed, then each `noteAdded` followed by its `cardAdded`. This keeps file order and puts each note before its card.
5. Record each card without scheduling state. Append validation derives the initial schedule from the batch timestamp.
6. Call `appendEvents` once.

The note input gains optional `tags`, defaulting to none, for the app layout. Importing 5,000 notes this way replays the log twice. Calling `addNote` in a loop would replay it twice per note.

The batch adds 2N events (and one for a new deck). Later reads replay them; see the [scheduling spec](../scheduling/implementation.md) on replay cost.

## The page

- Plain state: idle, reading, preview, file error, saving, saved, save error.
- Keep the file's bytes in memory, so that changing the delimiter or recovering from a language conflict re-reads without the picker.
- A language conflict reads the current deck, reruns `readNoteFile` and `planImport`, and returns to the preview.
- Use a live region for reading, errors, the import preview and the result.
- Reading and planning run on the main thread. If testing with 5,000 rows shows noticeable blocking, move them to a worker.

## Verification expectations

- **Decoding:** UTF-8, with and without a mark; UTF-16 of both byte orders; invalid UTF-8; NUL.
- **Parsing:** each delimiter; quoting, line breaks and doubled quotes; LF and CRLF; bare carriage return; unterminated and stray quotes with the right row number.
- **Layouts:** header matching by case and space; missing and repeated columns; short and long rows; a `writeNotes` file in both delimiters; each kind of structural fault in an app file.
- **Planning:** valid, problem and duplicate precedence; NFC; first row wins; existing notes; language changes.
- **Saving:** one `appendEvents` call; file order; each note before its card; atomic failure; deck language conflict; new IDs; tags kept. Run the same tests on the memory adapter and on concurrent IndexedDB connections.
- **Page:** each state, keyboard use, announcements, and recovery after a conflict.
- **Size:** a 5,000-row file in a real browser or `fake-indexeddb`, checking the time taken and that the main thread stays responsive.
