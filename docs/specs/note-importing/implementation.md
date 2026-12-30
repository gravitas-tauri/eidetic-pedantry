# Note import: implementation notes

Status: planned. [Behaviour](behaviour.md).

## Boundaries

| Layer | Addition |
| --- | --- |
| `src/infra/importExport` | Decoding, delimited parsing and layout reading, as pure functions over bytes and strings |
| `src/modules/note-import` | The page, its state, and the pure planning of an import |
| `src/modules/capture` | A batch function that saves many notes in one append |
| `src/app` | The import route and entry points from Library and deck pages |
| Core and storage adapters | Extend the atomic append contract to accept saved lexemes and completed checks alongside events. Keep the existing capture path for ordinary imports. |
| Lexicon | Reuse the [lookup port, cleaning, ranking and stored check format](../linking-notes-to-lexemes/implementation.md). Pass note grammar through planning, checks and atomic capture. |

## Reading a file

- `decodeNoteFile(bytes)` looks for a UTF-8 or UTF-16 byte order mark, decodes with `TextDecoder` in fatal mode, strips the mark, and rejects text containing NUL, which means an unmarked UTF-16 file.
- `parseRows` in `csv.ts` is an exported parser accepting comma, tab or semicolon, with strict syntax and row-numbered errors. `writeNotes` and `readNotes` retain their signatures and the two-value `NoteDelimiter`.
- `readNoteFile(text, delimiter?)` tries comma, tab and semicolon in order unless a delimiter is given. It returns the layout, delimiter, ignored columns and rows, each with its row number and either its fields or a problem reason.
- For the app layout (v3 with grammar or v2 without) it calls `readNotes()` for structure and maps its errors to file errors, so the format is read in one place. Rows are then checked as content, not structure. That layout is recognised only with comma or tab.
- For the Simple layout it matches headers ignoring case and spaces, resolves roles or two distinct languages against the supported codes and names, retains the language pair in column order, retains compact grammar cells and flags either width mismatch on nonblank records.

## Planning an import

`planImport(rows, existingNotes, pair)` is pure, with no storage or clock:

- Keep source spans during parsing. Track physical line and Unicode character within it, logical record and field index. Count CRLF once even in quotes. Map decoded token positions back across escaped quotes and trimming. Stop on an unsafe record boundary. Return structured diagnostics and prevent submission in the command as well as the page.
- Each [**language pack**](../../glossary.md#language-pack) defines allowed hint keys, choices, applicable parts of speech, compact tokens and expression recognition. Extend the sparse [**note grammar**](../../glossary.md#note-grammar) object with optional reflexivity and separability. Validate through shared rules during replay, editing, backup and app CSV round trips. Absent keys stay unknown. Merge only explicit labels and column values into note grammar. Contradictions and invalid tokens are both row errors. Derive article, pronoun and placeholder hints during cleaning, after consolidating duplicates. Share this resolution with Add note and Edit note.
- Pass immutable evidence into planning. Parse both sides independently into labelled alternatives, then pair by unambiguous correspondence. Require a single paradigm covering every proposed inflection. Retain original cells for literal fallback and preview. Preserve the literal decision through capture, reload and later checks so generic cleaning cannot silently select an alternative. Replan from original input on evidence changes and invalidate stale results.
- Group outputs in insertion order by trimmed NFC pair, including existing destination [**notes**](../../glossary.md#note). Accumulate explicit constraints across the whole group before selecting a winner. Compare populated hint sets and optional content, retaining original positions for the removal report. Union trimmed batch and file [**note tags**](../../glossary.md#note-tag) per retained output. Never update an existing **note**. Keep time and space linear in input size plus output and candidate data for bounded hint sets. Avoid a cross product of alternatives.
- For language headers, check the unordered pair against the deck before preview. Use the first language as the initial target for a new deck. Orient the loaded rows and extract Simple target grammar through the language pack before duplicate detection and linking. Recalculate when the person changes either language, without re-reading the file.

The existing notes come from one `Storage.readLibrary()` call when the file is read.

## Checking words

- Keep asynchronous work outside `planImport`. Use the planned notes in file order. Key results by original record and output ordinal in that plan, so equal target text with distinct meanings keeps separate decisions.
- Use a new request identity for every check. Invalidate it on cancellation, offline transition, preview replacement, conflict or page disposal. Ignore stale completion, errors and cleanup. Publish counts and results together only after the whole check succeeds. Report unexpected current failures through [reportError](../../../src/shared/reportError.ts).
- Bound concurrent reads and reuse lexicon files across rows. Allow a complete cached preview offline. On a cache miss discard partial results and let background lookup check individual notes after import. The preview holds one outcome per planned note plus its candidates. No database writes or open write transaction during lookup. Start the check after local planning when online, the pair is complete and the target language is supported. `planImport` itself makes no requests.
- Guard confirmation in the page action as well as the button. Snapshot the current plan and completed results together before saving.

## Saving

`addNotes(inputs, services)` in `capture` saves a batch; `addNote` calls it with one input so that there is one event-building path:

1. Build the provisional deck for Default, the selected ID or a fresh ID with the trimmed name. Each imported note gets recognition and production cards. Assign sorted event IDs and copy grammar and tags from planned rows.
2. Map results to the assigned note IDs. Emit `noteLinked` with `side: 'target'` and `via: 'import'` after each corresponding note and card. Collect saved lexemes by ID and versioned checks for every looked-up word so offline changes and confirmation work without another lookup.
3. Call `appendEvents` once with the expected pair. The adapter replays the stored log under its write lock, checks the selected ID and pair, rejects missing existing decks and validates named creation with the deck command rules.
4. Set a common timestamp later than the log maximum as needed. Validate by replaying the combined log before committing. Replay derives initial schedules. Commit events, saved lexemes and checks together in IndexedDB. Stage all three before publishing in memory. Preserve newer saved lexemes and roll back all writes on error.

For N notes, C cards and L links the batch adds N + C + L events (and one for a new deck). Later reads replay them; see the [scheduling spec](../scheduling/implementation.md) on replay cost.

## The page

- Plain state: idle, reading, preview, file error, saving, saved, save error.
- Keep the file's bytes in memory, so that changing the delimiter or recovering from a language conflict re-reads without the picker.
- A language conflict reads the current deck, reruns `readNoteFile` and `planImport`, and returns to the preview or reports a mismatched file.
- Use a live region for reading, errors, the import preview and the result.
- Reading and planning run on the main thread. If testing with 5,000 rows shows noticeable blocking, move them to a worker.

## Documents and verification

Keep [import behaviour](behaviour.md) and [dictionary matching on import](../linking-notes-to-lexemes/behaviour.md#import-a-file) aligned with the [linking design](../linking-notes-to-lexemes/implementation.md). Verify [acceptance examples](behaviour.md#acceptance-examples) with the following checks.

- **Linking:** Use deterministic candidate fixtures, deferred responses and simulated offline transitions. Check conflicting gender and part-of-speech hints, row identity, cancellation, retry, late errors, unsupported languages and zero preview writes. Verify offline Library choices after reopening. Force the last write to fail in both adapters and compare all stores before and after. Check that repeated confirmation commits once.

- **Decoding:** UTF-8, with and without a mark; UTF-16 of both byte orders; invalid UTF-8; NUL.
- **Parsing:** each delimiter; quoting, line breaks and doubled quotes; LF and CRLF; bare carriage return; unterminated and stray quotes with the right row number.
- **Layouts:** role and language orders, codes and names, alias collisions, mixed headers, deck mismatch, swap, cancellation and save; header matching by case and space; missing and repeated columns; short and long rows; a `writeNotes` file in both delimiters; each kind of structural fault in an app file.
- **Planning:** valid, problem and duplicate precedence; NFC; most complete compatible entry; existing notes; language changes.
- **Saving:** destination switching, scoped duplicates, deleted decks and concurrent name collisions; one `appendEvents` call; file order; each note before its cards; atomic failure; deck language conflict; new IDs; tags kept. Run the same tests on the memory adapter and on concurrent IndexedDB connections.
- **Page:** each state, keyboard use, announcements, and recovery after a conflict.
- **Size:** a 5,000-row file in a real browser or `fake-indexeddb`, checking the time taken and that the main thread stays responsive.

- **Textbook entries:** Use [small CSV fixtures](../../../tests/fixtures/note-import/) and a fixed in-memory dictionary for decoding and preview. Check each expected mapping independently of vocabulary lists and published dictionaries. Use the malformed file for field counts. Exercise atomic save through the import page tests. Assert original locations, final counts, independent IDs for expanded outputs, unchanged literal text after replay, cancellation, no partial writes and accessible tag and error controls on desktop and mobile.
