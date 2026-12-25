# Note import: functional specification

Status: current. [Implementation](implementation.md).

## Purpose

Import adds many notes at once from a file on the person's device. It follows [note management](../note-editing/behaviour.md): the same validation, trimming, fixed deck language pair and atomic save as adding one note. The file stays on the device. After the app shell is cached, ordinary import works offline without an account. Optional lexeme linking needs a connection. It uses accessible labels, keyboard-operable controls and clear loading, success and error feedback on desktop and mobile.

Import only adds notes. It never changes or deletes existing notes, cards, scheduling state or the review log. Export, backup and restore, and sync are outside this scope.

## Where it fits

Open **Import notes** at `#/data/import` from Data. Back returns to Data. The picker suggests `.csv`, `.tsv` and `.txt` but accepts any file. Only the contents determine the format.

```mermaid
flowchart TD
  J1s1["J1.1 Choose a file"] --> J1s2["J1.2 Read"] --> J1s4["J1.4 Preview"] --> J1s5["J1.5 Confirm"] --> J1s6["J1.6 Save"] --> J1s7["J1.7 Library"]
  J1s2 -->|read or format error| E1["E1 Cannot read"] --> J1s1
  J1s4 -->|no eligible rows| E2["E2 Nothing to add"] --> J1s1
  J1s4 -->|invalid data| E8["E8 Correct file"] --> J1s1
  J2s2 -->|conflict after interpretation| E8
  J1s4 -->|change selection| E3["E3 Recalculate"] -->|deck or delimiter| J1s2
  E3 -->|file| J1s1
  E3 -->|languages| J1s4
  J1s4 -->|leave or reload| E4["E4 Exit without saving"]
  J1s4 -->|opt in| J2s1["J2.1 Check words"] --> J2s2["J2.2 Recalculate"] --> J2s3["J2.3 Confirm links"] --> J2s4["J2.4 Save with links"]
  J2s4 -->|write fails| E6
  J2s4 -->|language conflict| E7
  J2s1 -->|change selection| E3
  J2s1 -->|leave| E4
  J2s1 -->|failed or cancelled| E5["E5 Ordinary import available"] --> J1s4
  J1s4 -->|offline or unsupported| E5
  J1s6 -->|write fails| E6["E6 Retry"] --> J1s4
  J1s6 -->|language conflict| E7["E7 Review saved languages"] --> J1s2
```

## Journey J1: Import notes

**Who and when.** Alex has no deck and a comma-separated file headed `target,base` with 3 notes, including *la maison* and *das Haus* as its meaning.

**Start.** Data › Import notes.

1. **Person** chooses the file under **Note file**.
2. **App** reads the file and local library and shows “Deck” set to “Default”, the layout, delimiter and language choices.
3. **Person** selects French as target and German as base.
4. **App** announces the [preview](#import-preview) with 3 notes to add.
5. **Person** enters “À plus!, Unité 2” in “Tags for all imported notes”, leaves linking unticked and selects **Import 3 notes**.
6. **App** shows “Importing notes…”, saves the deck, 3 notes with both tags and 3 recognition cards together and announces “Added 3 notes, skipped 0 duplicates.”
7. **Person** selects **View notes**.

**End.** The Library contains 3 new notes with no links. Background checks can suggest words later.

**Paths that leave this journey.** E1 (J1.2), E2–E5 and E8 (J1.4), E6–E7 (J1.6). An existing deck or a pair of language headers supplies both languages at J1.2 and goes directly to J1.4.

## Journey J2: Import with links

**Who and when.** Alex previews 4 notes for an empty French deck online.

**Start.** J1.4, using the [linking sample and counts](../linking-notes-to-lexemes/behaviour.md#journey-j4-import-and-link-single-matches).

1. **Person** ticks "Link words that have exactly one compatible match in the French lexicon".
2. **App** disables import during lookup, announces the counts from linking J4.3 and enables confirmation.
3. **Person** selects **Import 4 notes**.
4. **App** saves the [complete batch](#confirm-and-save) and announces "4 notes added, 1 linked."

**End.** The result offers **View notes** and **Import another file**. The Library has one linked note and one awaiting a choice.

**Paths that leave this journey.** E8 (J2.2), E3–E5 (J2.1–J2.3), E6–E7 (J2.4).

## Exception paths

### E1: Cannot read

- **Branches from:** J1.2. **When:** The file or local library cannot be read or the format is invalid.
- **Path:**
  1. **App** explains the [file error](#file-errors) or shows "Could not load notes. Please try again."
  2. **Person** chooses another file or selects **Try again** with the retained file.
- **Ends:** J1.1 or J1.2. Nothing saved.

### E2: Nothing to add

- **Branches from:** J1.4. **When:** All data rows are blank or duplicates.
- **Path:**
  1. **App** explains the counts and offers only **Choose another file**.
- **Ends:** J1.1. No lookup or save.

### E3: Change the preview

- **Branches from:** J1.4, J2.1–J2.3. **When:** The person selects **Swap languages**, changes either language, the deck, the delimiter or the file.
- **Path:**
  1. **App** discards the check as in [linking E19](../linking-notes-to-lexemes/behaviour.md#e19-import-without-opting-in-or-discard-a-check).
  2. **App** returns to the picker for another file, rereads for another deck or delimiter or recalculates from loaded rows for language changes.
- **Ends:** J1.1, J1.2 or J1.4 with linking unticked. Nothing saved.

### E4: Leave before confirming

- **Branches from:** J1.4, J2.1–J2.3. **When:** The person leaves or reloads.
- **Path:**
  1. **App** discards the file, preview and pending checks.
- **Ends:** Task ends without a draft or any writes.

### E5: Continue without linking

- **Branches from:** J1.4, J2.1–J2.3. **When:** Linking is unavailable, fails or is cancelled.
- **Path:**
  1. **App** follows [linking E7, E12, E17 and E19](../linking-notes-to-lexemes/behaviour.md#exception-paths). A missing lexicon hides the option. Offline disables it. A failed or cancelled check clears all proposed links.
- **Ends:** J1.4 with ordinary import available. Nothing saved. Ticking an enabled checkbox starts J2 again.

### E6: Save fails

- **Branches from:** J1.6, J2.4. **When:** The batch cannot be written.
- **Path:**
  1. **App** shows "Could not import notes. Your preview is still here; try again." and retains the file and valid preview.
- **Ends:** J1.4 or J2.3 for another attempt. The entire batch rolls back.

### E7: Another window chose different languages

- **Branches from:** J1.6, J2.4. **When:** The saved deck conflicts with the preview.
- **Path:**
  1. **App** discards the check and shows "Deck languages were chosen in another window. Check the updated preview."
  2. **App** shows the saved pair and rereads the file.
- **Ends:** J1.2. Nothing imported. A fresh confirmation is required.

### E8: Correct the file

- **Branches from:** J1.4, J2.2. **When:** A [**problem row**](../../glossary.md#problem-row) or a conflict remains after interpretation.
- **Path:**
  1. **App** disables confirmation and announces “Import blocked. Correct the file and try again.” It lists all safely identifiable errors with original locations and both sides of each conflict.
  2. **Person** selects **Choose another file** and selects the corrected file.
- **Ends:** J1.1. Nothing is written, including a new [**deck**](../../glossary.md#deck), checks or [**links**](../../glossary.md#lexeme-link).

## Reference

### Supported files

A note file is a delimited text file in one of two layouts.

#### Text

- **Encoding.** UTF-8, with or without a byte order mark, or UTF-16 (either byte order) with a byte order mark, as Excel writes for "Unicode Text". Any other encoding is a file error that asks the person to save the file as UTF-8. The app does not guess, because French, German, Spanish and Italian text is full of accented letters.
- **Line endings.** LF or CRLF; a final line ending is optional. A bare carriage return outside quotes is a file error.
- **Delimiters.** Comma, tab or semicolon (the default in many European spreadsheet locales). The delimiter is detected by trying them in that order and taking the first that gives a recognised header. It is shown in the import preview and the person can choose another, which re-reads the file.
- **Quoting.** A cell can be wrapped in double quotes. Inside quotes, delimiters and line breaks are kept and a quote is written twice. An unterminated quote, a quote in the middle of an unquoted cell, or text after a closing quote is a file error that names the row.
- **Not supported:** spreadsheet files (`.xlsx`, `.ods`), JSON, Anki exports and pasted text.

#### Layouts

The header row is required. The layout is recognised from it.

| | Simple layout | App layout |
| --- | --- | --- |
| Recognised by | `target` and `base`, or two distinct supported languages | A first header cell of `eidetic-notes-v3` or `eidetic-notes-v2` |
| Header | Any order; names matched ignoring case and surrounding spaces | `eidetic-notes-v3,id,schemaVersion,targetText,meaning,targetLanguageCode,baseLanguageCode,context,source,tags,grammar`. Version 2 omits grammar. |
| Delimiters | Comma, tab, semicolon | Comma, tab |
| Used | Two text columns, optional `context`, optional `source`, optional `grammar` | `targetText`, `meaning`, `targetLanguageCode`, `baseLanguageCode`, `context`, `source`, `tags`, `grammar` |
| Ignored | Every other column, listed in the import preview | `id`, `schemaVersion` |
| Cell values | Text, trimmed | As the app writes them: `context` and `source` are JSON strings or `null`, `tags` is a JSON array of strings and `grammar` is a JSON object or `null` |
| Language | `target` supplies target text and `base` supplies meaning, or match by language | Both codes must match the deck in order |

The app layout is the notes export format, described in [file formats](../file-formats/implementation.md). Importing it is not a restore:

- File IDs and schema versions are ignored and every note gets a new ID. Reusing IDs could make merged histories unreadable.
- Cards, scheduling and history are not in the file. Each note gets new cards according to the destination rules below.
- Importing an app file on the device it came from adds nothing, because every note is a duplicate note.

### Interpreting textbook entries

After selecting direction, interpret the [**target text**](../../glossary.md#target-text) and [**meaning**](../../glossary.md#meaning) before checking duplicates. Preserve valid app exports as structured data without reinterpreting their text or imposing compact column restrictions on saved fields. Conflicting explicit values across duplicates still block the file. A populated compact column belongs to the original target. Reversing language headers requires explicit exclusion with “Ignore grammar column”. Simple files have two explicit sources of [**note grammar**](../../glossary.md#note-grammar).

- One optional `grammar` column, also called `pos` or `part of speech`. Reject multiple aliases together. Trim and ignore case around dot-separated tokens. A blank cell supplies no hints. Start with a supported [**part of speech**](../../glossary.md#part-of-speech), then independent qualifiers in either order. Examples include `noun.f`, `noun.m.pl`, `adj`, `verb`, `verb.reflexive`, `verb.separable` and `verb.separable.reflexive`. An omitted qualifier is unknown. Unknown, empty internal, unsupported or incompatible tokens block the whole file. Separate qualifier columns have no special meaning.
- Recognised grammatical labels in the target, such as French `(f.)`, `(m./f. pl.)`, German `(n.)`, `(Subst.)` and either language’s `(adj.)` or `(v.)`. Remove recognised labels from card wording when the expression is resolved. Keep mixed prose intact.

#### Explicit and inferred grammar

Both languages use the same precedence, property by property. The column and recognised labels have equal authority. Articles, reflexive pronouns (`se`, `s’`, `sich`) and French textbook complements (`qn`, `qc`, `qn/qc`, `qc/qn`, including parenthesised forms) are linguistic clues. Parentheses alone do not make a complement an explicit label. Preserve these words in the note.

| Evidence | Outcome | Examples |
| --- | --- | --- |
| Compatible explicit values | Combine and save them. Narrow a shared gender to a compatible specific one. | `les Touaregs (m./f. pl.)` + `noun.m` gives `noun.m.pl`. `Haus (n.)` + `noun.sg` gives `noun.n.sg`. |
| Contradictory explicit values | Block the batch, including contradictions within a label, between duplicates or on literal alternatives. | `la tour (f.)` + `noun.m`, `Haus (n.)` + `noun.f`, `livre (m. f.)`. |
| Compatible explicit and inferred values | Supplement the explicit hints for lookup only. | `se perdre` or `sich erinnern` + `verb` suggests reflexive use. |
| Contradictory explicit and inferred values | Keep the explicit value. Discard inconsistent clues and their dependent qualifiers. | `la tour` + `noun.m`, `der See` + `noun.f`, `former (qn)` + `noun`, `sich freuen` + `noun`. |
| Conflicting inferences | Leave the disputed property unknown. Never resolve it by clue order. | In `le père de qn` the article and placeholder disagree about part of speech. With `noun.m` the noun choice is explicit. |

Only explicit values participate in duplicate conflicts and automatic exclusion. Recompute inferred hints from the wording so exporting and reimporting cannot promote them to explicit choices. Linked lexemes remain the sole source of exercise forms. A dictionary disagreement can require confirmation but cannot invalidate the file.

Apply annotations to the alternative they describe. Use these outcomes in the [**import preview**](../../glossary.md#import-preview).

1. **One verified paradigm.** When one [**lexeme**](../../glossary.md#lexeme) accounts for every supplied spelling and its labels, retain its [**lemma**](../../glossary.md#lemma) and shared hints once. The [**gender**](../../glossary.md#gender) and number of a single alternative do not constrain the whole entry.
2. **Paired nouns.** Expand distinct gendered headwords with unambiguous corresponding translations into independent [**notes**](../../glossary.md#note), matching by **gender** even when order differs. A French `noun.mf` hint narrows to each output’s gender. A single gender conflicts with the pair. Expand supported German contractions for every synonym. Preserve source, context and [**note tags**](../../glossary.md#note-tag) on each output, with independent [**cards**](../../glossary.md#card) and **links**. Show the original and all outputs side by side in the preview.
3. **Shared spelling.** Keep one **note** with both alternatives when either language shares a spelling. Preserve context unchanged for editing, flag shared context on expansion and never fabricate a sentence. Displaying context on the **prompt** is a separate Study issue.
4. **Literal.** Preserve both complete expressions when correspondence or inflection cannot be established, including unavailable dictionary evidence. Flag uncertain interpretations as “Kept original text”. Never strip part of an uncertain expression or automatically link its first alternative. Ordinary [**phrases**](../../glossary.md#phrase) remain valid. Explicit column errors still block the file.

Ordinary preview uses local evidence only. Optional online verification can change the planned outputs. Show the complete recalculated preview before confirmation. Cancelling or losing verification restores the local plan. No dictionary is required to save.

### German and French word mapping

The target language determines how a field is read. The base text is a translation. Only a verified pairing of alternatives splits both fields. Keep the learner’s wording, including articles and complements, unless a rule below explicitly replaces it. Do not supply missing articles or infer a sense from the translation.

The following examples use the [import fixtures](../../../tests/fixtures/note-import/). Each row describes the saved text and hints first, then the expected result if the person selects [linking](../linking-notes-to-lexemes/behaviour.md). A hint describes the intended use. Only a linked lexeme supplies exercise forms.

| Language and class | Input and optional column | Saved note and lookup |
| --- | --- | --- |
| German noun | `das Haus`, `noun.n.sg` | Keep the article. Look up `Haus` as a neuter noun. |
| German noun | `die Häuser`, `noun.pl` | Keep the plural. Match recorded `Häuser` to `Haus`. The article alone does not establish feminine gender. `Haus` labelled plural requires confirmation. |
| German verb | `essen`, `verb` | Choose the verb over `Essen` the noun. Without the hint show both. |
| German verb | `anfangen`, `verb.separable` or `sich erinnern`, `verb.reflexive` | Keep the pronoun where present. Link to the ordinary verb paradigm. A mixed-use verb such as `übersetzen` supports either use. |
| German adjective | `schnell`, `adj` | Keep the spelling and select the adjective. A missing adjective stays unlinked. Source-list abbreviations such as `adv.adj` belong to list preparation and are invalid in the import column. |
| French noun | `le tour`, `noun.m` and `la tour`, `noun.f` | Preserve each article and select the corresponding noun. Bare `tour` without hints remains ambiguous. |
| French noun | `les Touaregs (m./f. pl.)` | Save `les Touaregs` with noun, both genders and plural. Match the recorded plural to the noun even when an adjective also matches. |
| French paired nouns | `l'artisan (m.) / l'artisane (f.)` with `der/die Handwerker/in` | Save two notes. Match by gender and look up the two headwords independently. Keep shared spellings or unresolved alternatives together and unlinked. |
| French verb | `se perdre (dans qc)`, `former qn/qc` | Keep the complements. Look up `perdre` with reflexive evidence and `former` as a verb. A multiword phrase such as `faire partie de qc` keeps verb evidence without a link. |
| French adjective | `impérial/impériale / impériaux (m. pl. adj.)` | Verify both forms against one adjective before saving `impérial`. Otherwise retain the complete literal. Do not apply the final gender and number to the whole paradigm. |

A contradiction between explicit hints or an invalid column blocks the batch. Missing, ambiguous or incompatible dictionary evidence affects linking only. Preserve manual choices. Do not silently link the first word of an unresolved alternative.

### Simple headers

Simple layout files have these further rules:

- Use exactly one of these header styles, in either column order. Ignore case and surrounding spaces.
  - Roles: `base,target` with `das Buch,le livre` gives target text *le livre* and meaning *das Buch*.
  - Languages: use codes or full names from English (en), French (fr), German (de), Italian (it) and Spanish (es). For a French target and German base, `fr,de` or `French,de` with `le livre,das Buch` gives the same note.
- Reject repeated column names, repeated languages (including `fr,French`), mixed roles and languages, incomplete pairs and more than two recognised languages. Other columns remain eligible to be ignored.
- Each nonblank record must have exactly the declared number of cells. Optional columns may be omitted from the header. Use empty cells for missing optional values.

App layout files are machine-written, so any structural fault stops the import as a file error naming the row: a wrong number of cells, a cell that is not valid JSON of the expected kind, or bad quoting.

### Rows

A **row** is one record of the file. Numbers match a spreadsheet's, with the header as row 1; a quoted cell with line breaks is still one row.

- A Simple layout row whose cells are all blank is ignored and not counted. A blank app-layout row is a file error under the strict app codec.
- A **problem row** blocks the batch (E8). Examples include missing required text, wrong width, incompatible languages or invalid explicit grammar. Validate every record before eliminating duplicates.
- Group outputs by trimmed, case-sensitive Unicode NFC **target text** and **meaning** within the destination **deck**. Compare all explicit hints within each group, including existing **notes**. Conflicting values block the batch even when a less specific entry appears first or both conflicts come from existing **notes** matching an incoming pair.
- For compatible [**duplicate notes**](../../glossary.md#duplicate-note), keep an existing **note** unchanged. Within the file prefer a strict superset of compatible hints, then more populated optional content, then the earliest **row**. Merge complementary hints, tags and missing optional content. Different nonblank contexts require correction before saving. Show merged values. Preserve first group position. Show each removed pair, original and retained **row** numbers or existing destination, and the reason. Different **meanings** survive independently.
- A different source alone does not make a distinct **note**. Expose both sources in the removal list.
- Saved text is trimmed but not normalised, as when adding one note. Blank optional fields are left out.

### Languages

The selected existing deck supplies the [target and base languages](../choosing-deck-languages/behaviour.md). Language headers must match both deck languages in either order. Map each value by language. A mismatch follows E1 before any rows are imported.

After reading the file, “Deck” offers Default, all other existing decks and “New deck”. A mismatch still allows changing decks with the same file. “New deck” requires a trimmed, non-empty “Deck name” distinct from Default and existing names ignoring case. An invalid name blocks confirmation and receives focus on preview. A taken name shows “Choose a different deck name.” A deleted selection or a name taken during save stops the import with “Deck unavailable. Check the deck and name.” Choose again or correct the name and confirm a fresh preview. Nothing is saved until confirmation.

When import creates a deck, including Default, show Recognition and Production selected by default and require at least one. Save the choice as the new deck's defaults and create those cards for each imported note. Imports into an existing deck continue to create recognition cards. If another window creates Default before confirmation, reject the import and require a fresh preview.

For a new deck with language headers, show the first language column as target and the second as base. **Swap languages** exchanges the two labels and the corresponding text in every row, keeping context and source in place. Focus stays on the button. With role headers or an app file, the learner chooses both languages explicitly. Changing either choice recalculates the preview from the loaded rows. Saving the first batch fixes the pair. An unsupported app file version is a file error even with simple column names.

### Import preview

After reading the file, and before anything is saved, show:

- The layout and delimiter, and both languages (with choices for a new deck).
- Show source **rows**, resulting **notes**, ignored columns and expandable lists of transformations, literal warnings and removed duplicates. Count each output separately.
- “Tags for all imported notes” accepts comma or Enter separators. Trim, ignore blanks, keep internal spaces and combine with existing file tags once each. Apply only to new **notes**. Clear for the next file.

Show the unticked linking checkbox only for a complete, distinct language pair with a published target lexicon and at least one note to add. The [linking counts](../linking-notes-to-lexemes/behaviour.md#import-counts) cover only those notes. The checkbox remains operable during an online check so the person can cancel.

The actions are:

- **Import N notes** is disabled during lookup, on any error and until the two languages are distinct and complete.
- **Choose another file**.

If no notes would be added, say why (no rows, every row a duplicate note) and offer only **Choose another file**.

Leaving the page saves nothing. A reload discards the file; there is no draft to warn about.

### Error locations

Report “Line 5, character 17, field 3 (context)” with the reason. Count physical lines, characters from the start of that line and fields within the logical record from one. Include delimiters and quotes in character positions. A quoted newline resets the character count while retaining the field. Also give the spreadsheet **row** when different. Point to the offending token or first unexpected field, or the end for missing content. Stop at unsafe quoting boundaries.

### File errors

A file error stops everything and saves nothing. It states the reason and, where relevant, the row.

- The file cannot be read, or is not in a supported encoding.
- The header is missing or matches neither layout. Show the headers found and the names expected.
- A Simple header is incomplete, repeated or ambiguous. Identify the supplied headers and explain how to supply one pair.
- Language headers disagree with the existing deck. Show both pairs, for example "Expected French and German. Found French and English. Choose a file with the deck languages."
- A quoting fault in either layout, or a structural fault in an app layout file.
- The file has a header but no rows.

### Confirm and save

- Importing saves every note and its recognition card, and the selected deck if needed, as one atomic batch. With linking selected, the same batch includes the confirmed single compatible matches, their saved lexemes and the completed checks for all looked-up words. A failure leaves no partial import.
- Confirmation fixes the batch. While saving, prevent duplicate submissions, changes and navigation. Losing connectivity after confirmation cannot strip links from the batch.
- Notes keep file order. Cards are new at the recorded import time; session size and selection determine how many reach each session.
- On failure, keep the file and the import preview and offer another attempt. If another window set a different pair, show both saved languages, re-read the file and ask the person to check the new import preview before importing.
- Duplicate notes are found when the file is read. A matching note added in another window afterwards is not noticed.

### Result

Report the notes added and duplicate notes skipped. Include the number linked for J2, keeping skipped counts separate. Link to the Library with **View notes**, and offer **Import another file**. Announce the result. The imported notes can be edited and deleted like any other.

### Offline, durability and recovery

The rules of [note management](../note-editing/behaviour.md) apply. The file is read locally, offline is not an error, and local persistence is not a backup.

## Decisions

Keep linking optional so an unavailable lexicon cannot block capture. A fresh preview requires fresh consent because different rows or a different language may produce different links. A [conflicting single candidate](../linking-notes-to-lexemes/behaviour.md#import-counts) needs confirmation in the Library.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | Quoted delimiters, doubled quotes and line breaks survive. Optional fields may be absent. Extra columns are listed. Each resulting note gets a recognition card in file order. |
| 2 | J1, E3 | Detect comma, tab and semicolon. Changing delimiter rereads the file. |
| 3 | J1, E1 | Accents survive UTF-8 with or without a mark and marked UTF-16 in either byte order. Invalid UTF-8 saves nothing. |
| 4 | E1 | Unreadable file or library, missing or repeated header, missing target column and unterminated quotes each prevent saving and permit recovery. |
| 5 | E8 | One blank target among five records blocks all five. No valid subset can be saved. |
| 6 | E2 | Reimport the file or supply only blank rows. No linking control, lookup or write. |
| 7 | J1, E1 | App files preserve grammar, tags and languages with fresh IDs. A structural fault aborts the whole file. |
| 8a | J1, E3 | Switch from a mismatched Default to Travel. Only Travel duplicates count and only Travel receives notes. |
| 8b | J1, E3 | Choose New deck, name it Travel and swap inferred languages. Save the displayed pair atomically. A taken name or deleted destination saves nothing. |
| 8 | J1 | Require two distinct languages for the first deck. Reuse its fixed pair thereafter. |
| 9 | J2, E7 | A conflicting deck forces a fresh preview with saved languages, no links selected and another confirmation. |
| 10 | J1 | Import 5,000 rows as one batch. |
| 11 | J1, J2 | Keyboard users can reach every control. Announce preview, lookup, errors and result on desktop and mobile. |
| 12 | J2 | The four outputs in linking J4 yield one automatic **link** and one offline choice. Existing schedules remain unchanged. |
| 13 | J2, E3, E4 | Replace the file, change delimiter or either language, leave or reload during lookup. Ignore late successes and failures. Repeat after lookup completes. |
| 14 | E5 | Offline or unsupported previews fetch nothing. Unticking or a failed lookup permits unlinked import. Retry checks the current preview only. |
| 15 | J1, J2, E6 | A failed final write leaves no new deck, notes, cards, links, saved lexemes or checks. Retry commits once even on repeated presses. |
| 16 | J2 | A conflicting single match counts as needing confirmation and remains available in the Library without a link. |
| 17 | J1 | For a French target and German base, both role orders and both language orders give *le livre* with meaning *das Buch*. Preserve context and source across comma, tab and semicolon files. |
| 18 | J1, E3, E4 | With no deck, `German,FR` starts with German as target. Swap to French, recheck duplicates and clear any link check. Cancel creates nothing. Confirm saves the displayed pair and mapped values. |
| 19 | E1, E7 | Reject missing, repeated, mixed or extra language columns. For a mismatched deck, including one created during preview, show both pairs and leave all records untouched. |
| 20 | E8, J1 | [German examples](../../../tests/fixtures/note-import/de-en.csv) retain both `laufen` translations. The [extra field](../../../tests/fixtures/note-import/extra-field.csv) blocks the whole batch. |
| 21 | J1 | Add generic `verb` duplicates in a test copy. Keep separable `anfangen`, reflexive `erinnern` and reflexive `fühlen` regardless of order. Keep the first `arbeiten` on a tie. Trim the space before `verb` in `part of speech`. |
| 22 | E8 | `verb.refelxive`, `noun.separable`, conflicting `noun.m` and `noun.f` for one pair or `(f.)` with explicit `noun.m` block the entire file. A duplicate cannot hide an error. |
| 23 | J1 | [French examples](../../../tests/fixtures/note-import/fr-de.csv) keep `les Touaregs` with both genders and plural and `les travaux` with masculine plural. |
| 24 | J2, E5 | `impérial/impériale / impériaux (m. pl. adj.)` yields one `impérial` adjective with verified forms. Neither side displays the annotation. Without evidence keep the whole expression literal and unlinked. |
| 25 | J1 | The artisan pair yields `l'artisan` → `der Handwerker, der Handwerksmeister` and `l'artisane` → `die Handwerkerin, die Handwerksmeisterin`. Both inherit source and batch tags. Swapping the order of fully labelled translations preserves the pairing. |
| 26 | J1 | Preserve `des milliers de (personnes/choses)` and `être composé/composée (de qn/qc)` intact. An uncertain slash pair stays whole with a warning, including `former/créer qn/qc`. The slash within the placeholder alone is safe. |
| 27 | J1 | Enter `À plus!, Unité 2, À plus!` on a file tagged `Unité 2`. Each new **note** has both tags once. Existing duplicates stay unchanged. |
| 28 | E1 | After four physical lines, `abc,def,abcdefgh"i` reports line 5, character 17, field 3. Repeat with a quoted multiline field and CRLF. Report the physical line and logical **row** independently. |
| 29 | J1 | The shared spelling keeps one `l'Arabe` with `der Araber / die Araberin` and both **genders**. Keep one pair when only the base spelling is shared too. |
| 30 | E3, E8 | Reverse German and English with a populated compact column. Block until “Ignore grammar column” is checked. Restoring direction restores the column. |
| 31 | J1, E8 | Combine complementary hints and show the result. Competing contexts identify the context field and block confirmation until resolved in the file, including after a language swap with the grammar column ignored. Different sources appear in the removal report. |
