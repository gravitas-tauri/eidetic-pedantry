# Note import

Status: current. [Implementation](implementation.md).

## Purpose

I can add [**notes**](../../glossary.md#note) from a local file without changing existing notes, cards, schedules or review history. Ordinary import works offline.

## Import notes

- In Library or on a deck page I choose **+ Add notes → Import notes**.
- I pick a file. The picker suggests CSV, TSV and TXT. The contents determine the format.
- I check the destination and language pair. Starting from a deck preselects it. I can switch before importing or create a deck if needed.
- I enter *Paris, Travel* in **Tags for all notes** and check the preview, including imported hints, dictionary matches and duplicates.
- I choose **Import 3 notes**. I see how many were added to the destination and how many duplicates were skipped.
- **View notes** opens Library if I started there, otherwise the destination deck. I can also import another file.

## Check the preview

- A failed local read lets me retry with the same file or choose another. An invalid row blocks the whole batch. I see the location and reason so I can correct the file.
- Changing the file, deck or delimiter rereads the input. Changing languages recalculates from loaded rows. Both discard superseded checks and ignore late replies.
- When the lexicon is available online or all required segments are cached, the preview checks words and shows which will link. Cancelling the check or losing the connection restores the local preview. I can still import, and the notes [link later](../linking-notes-to-lexemes/behaviour.md#link-later).
- If another window chooses different languages, I see the saved pair and must confirm a fresh preview.
- Leaving before confirmation discards the preview and saves nothing. A failed save keeps the preview for retry.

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

The app layout is the notes export format, described in [file formats](../../file-formats.md#csv-and-tsv-notes). Importing it is not a restore:

- File IDs and schema versions are ignored and every note gets a new ID. Reusing IDs could make merged histories unreadable.
- Cards, scheduling and history are not in the file. Each note gets new cards according to the destination rules below.
- Importing an app file on the device it came from adds nothing, because every note is a duplicate note.

### Interpreting textbook entries

After selecting direction, interpret the [**target text**](../../glossary.md#target-text) and [**meaning**](../../glossary.md#meaning) before checking duplicates. Preserve valid app exports as structured data without reinterpreting their text or imposing compact column restrictions on saved fields. A populated compact column belongs to the original target. Reversing language headers requires explicit exclusion with “Ignore grammar column”. Simple files have two explicit sources of [**note grammar**](../../glossary.md#note-grammar).

- One optional `grammar` column, also called `pos` or `part of speech`. Reject multiple aliases together. Trim and ignore case around dot-separated tokens. A blank cell supplies no hints. Start with a supported [**part of speech**](../../glossary.md#part-of-speech), then independent qualifiers in either order. Examples include `noun.f`, `noun.m.pl`, `adj`, `verb`, `verb.reflexive`, `verb.separable` and `verb.separable.reflexive`. An omitted qualifier is unknown. Unknown, empty internal, unsupported or incompatible tokens block the whole file. Separate qualifier columns have no special meaning.
- Recognised grammatical labels in the target, such as French `(f.)`, `(m./f. pl.)`, German `(n.)`, `(Subst.)` and either language’s `(adj.)` or `(v.)`. Remove recognised labels from card wording when the expression is resolved. French recognises gender (`m.`, `f.`, `m./f.`), number (`sg.`, `pl.`) and part of speech (`n.`, `adj.`, `v.`). Gender without an explicit part of speech indicates a noun. Keep unfamiliar or mixed prose, a label with no target text and labels specific to separate alternatives intact.

#### Explicit and inferred grammar

Both languages use the same precedence, property by property. The column and recognised labels have equal authority. Articles, reflexive pronouns (`se`, `s’`, `sich`) and French textbook complements (`qn`, `qc`, `qn/qc`, `qc/qn`, including parenthesised forms) and their German equivalents (`jmd`, `etw` and their case forms) are linguistic clues that imply hints. Parentheses alone do not make a complement an explicit label. Preserve these words in the note.

| Evidence | Outcome | Examples |
| --- | --- | --- |
| Compatible explicit values | Combine and save them. Narrow a shared gender to a compatible specific one. | `les Touaregs (m./f. pl.)` + `noun.m` gives `noun.m.pl`. `Haus (n.)` + `noun.sg` gives `noun.n.sg`. |
| Contradictory explicit values | Block the batch like an invalid hint, showing the row and both values. This covers contradictions within a label, between the label and column, between duplicates and on literal alternatives. | `la tour (f.)` + `noun.m`, `Haus (n.)` + `noun.f`, `livre (m. f.)`. |
| Compatible explicit and inferred values | Use both to match. Save only the explicit hints. | `se perdre` or `sich erinnern` + `verb` suggests reflexive use. |
| Contradictory explicit and inferred values | Keep the explicit value. Discard inconsistent clues and their dependent qualifiers. | `la tour` + `noun.m`, `der See` + `noun.f`, `former (qn)` + `noun`, `sich freuen` + `noun`. |
| Conflicting inferences | Leave the disputed property unknown. Never resolve it by clue order. | In `le père de qn` the article and placeholder disagree about part of speech. With `noun.m` the noun choice is explicit. |

With no explicit value, an implied hint applies on its own. Only explicit values are saved as hints. Every accepted hint can [exclude a match](../linking-notes-to-lexemes/behaviour.md#import-counts), even the only one. Recompute implied hints from the wording so exporting and reimporting cannot promote them to explicit choices. Linked lexemes remain the sole source of exercise forms. A dictionary disagreement can require confirmation but cannot invalidate the file.

Apply annotations to the alternative they describe. Use these outcomes in the [**import preview**](../../glossary.md#import-preview).

1. **One verified paradigm.** When one [**lexeme**](../../glossary.md#lexeme) accounts for every supplied spelling and its labels, retain its [**lemma**](../../glossary.md#lemma) and shared hints once. The [**gender**](../../glossary.md#gender) and number of a single alternative do not constrain the whole entry.
2. **Paired nouns.** Expand distinct gendered headwords with unambiguous corresponding translations into independent [**notes**](../../glossary.md#note), matching by **gender** even when order differs. A French `noun.mf` hint narrows to each output’s gender. A single gender conflicts with the pair. Expand supported German contractions for every synonym. Preserve source, context and [**note tags**](../../glossary.md#note-tag) on each output, with independent [**cards**](../../glossary.md#card) and **links**. Show the original and all outputs side by side in the preview.
3. **Shared spelling.** Keep one **note** with both alternatives when either language shares a spelling. Preserve context unchanged for editing, flag shared context on expansion and never fabricate a sentence. Displaying context on the **prompt** is a separate Study issue.
4. **Literal.** Preserve both complete expressions when correspondence or inflection cannot be established, including unavailable dictionary evidence. Flag uncertain interpretations as “Kept original text”. Never strip part of an uncertain expression or automatically link its first alternative. Ordinary [**phrases**](../../glossary.md#phrase) remain valid. Explicit column errors still block the file.

The first preview uses local evidence only. The lexeme lookup then runs by itself where possible and can change the planned outputs. Show the complete recalculated preview before confirmation. Cancelling or losing verification restores the local plan. No dictionary is required to save.

### German and French word mapping

The target language determines how a field is read. The base text is a translation. Only a verified pairing of alternatives splits both fields. Keep the learner’s wording, including articles and complements, unless a rule below explicitly replaces it. Do not supply missing articles or infer a sense from the translation.

The following examples use the [import fixtures](../../../tests/fixtures/note-import/). Each row describes the saved text and hints first, then the expected result of [dictionary matching](../linking-notes-to-lexemes/behaviour.md). A hint describes the intended use. Only a linked lexeme supplies exercise forms.

| Language and class | Input and optional column | Saved note and lookup |
| --- | --- | --- |
| German noun | `das Haus`, `noun.n.sg` | Keep the article. Look up `Haus` as a neuter noun. |
| German noun | `die Häuser`, `noun.pl` | Keep the plural. Match recorded `Häuser` to `Haus`. *Die* fits a feminine noun or a plural. `Haus` labelled plural requires confirmation. |
| German verb | `essen`, `verb` | Choose the verb over `Essen` the noun. Without the hint show both. |
| German verb | `anfangen`, `verb.separable` or `sich erinnern`, `verb.reflexive` | Keep the pronoun where present. Link to the ordinary verb paradigm. A mixed-use verb such as `übersetzen` supports either use. |
| German adjective | `schnell`, `adj` | Keep the spelling and select the adjective. A missing adjective stays unlinked. Source-list abbreviations such as `adv.adj` belong to list preparation and are invalid in the import column. |
| French noun | `le tour`, `noun.m` and `la tour`, `noun.f` | Preserve each article and select the corresponding noun. Without the column, the article selects the same noun. Bare `tour` without hints remains ambiguous. |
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
- A **problem row** blocks the batch. Examples include missing required text, wrong width, incompatible languages or invalid explicit grammar. Validate every record before eliminating duplicates.
- Group outputs by trimmed, case-sensitive Unicode NFC **target text** and **meaning** within the destination **deck**. Compare all explicit hints within each group, including existing **notes**. Conflicting values block the batch even when a less specific entry appears first or both conflicts come from existing **notes** matching an incoming pair.
- For compatible [**duplicate notes**](../../glossary.md#duplicate-note), keep an existing **note** unchanged. Within the file prefer a strict superset of compatible hints, then more populated optional content, then the earliest **row**. Merge complementary hints, tags and missing optional content. Different nonblank contexts require correction before saving. Show merged values. Preserve first group position. Show each removed pair, original and retained **row** numbers or existing destination, and the reason. Different **meanings** survive independently.
- A different source alone does not make a distinct **note**. Expose both sources in the removal list.
- Saved text is trimmed but not normalised, as when adding one note. Blank optional fields are left out.

### Languages

The selected existing deck supplies the [target and base languages](../managing-decks/behaviour.md#deck-languages). Language headers must match both deck languages in either order. Map each value by language. A mismatch shows both pairs before any rows are imported.

After reading the file, “Deck” offers every existing deck and “New deck”. It starts on the deck I came from, otherwise the first deck. With no decks it starts on “New deck”. A mismatch still allows changing decks with the same file. “New deck” requires a trimmed, non-empty “Deck name” distinct from existing names ignoring case. An invalid name blocks confirmation and receives focus on preview. A taken name shows “Choose a different deck name.” A deleted selection or a name taken during save stops the import with “Deck unavailable. Check the deck and name.” Choose again or correct the name and confirm a fresh preview. Nothing is saved until confirmation.

As in [manual entry](../note-editing/behaviour.md#create-a-note), each imported note gets recognition and production together, independent of deck defaults.

For a new deck with language headers, show the first language column as target and the second as base. **Swap languages** exchanges the two labels and the corresponding text in every row, keeping context and source in place. Focus stays on the button. With role headers or an app file, the learner chooses both languages explicitly. Changing either choice recalculates the preview from the loaded rows. Saving the first batch fixes the pair. An unsupported app file version is a file error even with simple column names.

### Import preview

After reading the file, and before anything is saved, show:

- The layout and delimiter, and both languages (with choices for a new deck).
- Show source **rows**, resulting **notes**, ignored columns and lists of transformations, literal warnings and removed duplicates. Count each output separately.

- [Tags](../../idle-design-musings.md#notes) combine with file tags once per new note. Keep internal spaces and clear the field for the next file.
- Show [dictionary results](../linking-notes-to-lexemes/behaviour.md#import-counts) for retained notes only. Check the lexicon only for a complete pair and supported target language.

The actions are:

- **Import N notes** is disabled during lookup, on any error and until the two languages are distinct and complete.
- **Choose another file**.

If no notes would be added, say why (only blank rows or every row a duplicate note) and offer only **Choose another file**.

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

- Importing saves every note and both vocabulary cards, and the selected deck if needed, as one atomic batch. The same batch includes the confirmed single compatible matches, their saved lexemes and the completed checks for all looked-up words. A failure leaves no partial import.
- Confirmation fixes the batch. While saving, prevent duplicate submissions, changes and navigation. Losing connectivity after confirmation cannot strip links from the batch.
- Notes keep file order. Cards are new at the recorded import time; session size and selection determine how many reach each session.
- On failure, keep the file and the import preview and offer another attempt. If another window set a different pair, show both saved languages, re-read the file and ask the person to check the new import preview before importing.

## Decisions

Allowing import without the online check lets me work offline. The same matching runs later when the dictionary is available. Contradictory explicit hints block the file because only I can tell which is right. Ambiguous words and conflicting matches wait for [Review grammar](../linking-notes-to-lexemes/behaviour.md#review-grammar).

## Acceptance examples

- Quoted delimiters, doubled quotes and line breaks survive. Optional fields may be absent. Extra columns are listed. Each resulting note gets both vocabulary cards in file order.
- Detect comma, tab and semicolon. Changing delimiter rereads the file.
- Accents survive UTF-8 with or without a mark and marked UTF-16 in either byte order. Invalid UTF-8 saves nothing.
- Unreadable file or library, missing or repeated header, missing target column and unterminated quotes each prevent saving and permit recovery.
- One blank target among five records blocks all five. No valid subset can be saved.
- Reimport the file or supply only blank rows. No verification control, lookup or write.
- App files preserve grammar, tags and languages with fresh IDs. A structural fault aborts the whole file.
- Switch from a mismatched Default to Travel. Only Travel duplicates count and only Travel receives notes.
- Choose New deck, name it Travel and swap inferred languages. Save the displayed pair atomically. A taken name or deleted destination saves nothing.
- Require two distinct languages for the first deck. Reuse its fixed pair thereafter.
- A conflicting deck forces a fresh preview with saved languages, checks recalculated and another confirmation.
- Import 5,000 rows as one batch.
- Keyboard users can reach every control. Announce preview, lookup, errors and result on desktop and mobile.
- The [four dictionary examples](../linking-notes-to-lexemes/behaviour.md#import-a-file) yield one automatic **link** and one offline choice. Existing schedules remain unchanged.
- Replace the file, change delimiter or either language, leave or reload during lookup. Ignore late successes and failures. Repeat after lookup completes.
- Offline or unsupported previews fetch nothing. A cancelled or failed lookup permits local import. Retry checks the current preview only.
- A failed final write leaves no new deck, notes, cards, links, saved lexemes or checks. Retry commits once even on repeated presses.
- Import `la tour` online with no grammar column. It links to the feminine noun and saves no hint.
- A conflicting single match counts as needing confirmation and remains available in the Library without a link.
- For a French target and German base, both role orders and both language orders give *le livre* with meaning *das Buch*. Preserve context and source across comma, tab and semicolon files.
- With no decks, import a file. I must enter a deck name before confirming.
- With no deck, `German,FR` starts with German as target. Swap to French, recheck duplicates and repeat the dictionary checks. Cancel creates nothing. Confirm saves the displayed pair and mapped values.
- Reject missing, repeated, mixed or extra language columns. For a mismatched deck, including one created during preview, show both pairs and leave all records untouched.
- [German examples](../../../tests/fixtures/note-import/de-en.csv) retain both `laufen` translations. The [extra field](../../../tests/fixtures/note-import/extra-field.csv) blocks the whole batch.
- Add generic `verb` duplicates in a test copy. Keep separable `anfangen`, reflexive `erinnern` and reflexive `fühlen` regardless of order. Keep the first `arbeiten` on a tie. Trim the space before `verb` in `part of speech`.
- `verb.refelxive`, `noun.separable`, conflicting `noun.m` and `noun.f` for one pair or `(f.)` with explicit `noun.m` block the entire file. A duplicate cannot hide an error.
- [French examples](../../../tests/fixtures/note-import/fr-de.csv) keep `les Touaregs` with both genders and plural and `les travaux` with masculine plural.
- `impérial/impériale / impériaux (m. pl. adj.)` yields one `impérial` adjective with verified forms. Neither side displays the annotation. Without evidence keep the whole expression literal and unlinked.
- The artisan pair yields `l'artisan` → `der Handwerker, der Handwerksmeister` and `l'artisane` → `die Handwerkerin, die Handwerksmeisterin`. Both inherit source and batch tags. Swapping the order of fully labelled translations preserves the pairing.
- Preserve `des milliers de (personnes/choses)` and `être composé/composée (de qn/qc)` intact. An uncertain slash pair stays whole with a warning, including `former/créer qn/qc`. The slash within the placeholder alone is safe.
- Enter `À plus!, Unité 2, À plus!` on a file tagged `Unité 2`. Each new **note** has both tags once. Existing duplicates stay unchanged.
- After four physical lines, `abc,def,abcdefgh"i` reports line 5, character 17, field 3. Repeat with a quoted multiline field and CRLF. Report the physical line and logical **row** independently.
- The shared spelling keeps one `l'Arabe` with `der Araber / die Araberin` and both **genders**. Keep one pair when only the base spelling is shared too.
- Reverse German and English with a populated compact column. Block until “Ignore grammar column” is checked. Restoring direction restores the column.
- Combine complementary hints and show the result. Competing contexts identify the context field and block confirmation until resolved in the file, including after a language swap with the grammar column ignored. Different sources appear in the removal report.
