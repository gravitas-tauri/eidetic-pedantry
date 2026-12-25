# Publishing lexicons

Status: current. See the [implementation](implementation.md) and [build instructions](../../../data-src/README.md).

## Purpose

A correction to the plural of a French noun should reach learners even if it comes from the same Wiktionary dump. Rebuilding the same words and indexes should leave devices free to reuse their cached files.

Publication determines which grammar data is available for each language. [Linking **notes** to **lexemes**](../linking-notes-to-lexemes/behaviour.md) describes how a device finds matches, refreshes saved copies and handles missing words.

## Inputs and relationships

Suppose the French extract dated `2026-10-01` contains both senses of *livre*. The book and the pound have different [**genders**](../../glossary.md#gender), so they have distinct IDs, `fr:livre:noun:m` and `fr:livre:noun:f`. Correcting a plural changes the French [**lexicon**](../../glossary.md#lexicon) while preserving those IDs. German has its own publication.

| Value | What it identifies |
| --- | --- |
| [**Source date**](../../glossary.md#source-date) | The Wiktionary dump used for extraction and attribution |
| [**Content hash**](../../glossary.md#content-hash) | The generated files and [**lookup**](../../glossary.md#lexeme-lookup) indexes for one language |
| [**Lexicon version**](../../glossary.md#lexicon-version) | The publication a device can fetch, such as `2026-11-02T09:15:30.000Z` |

## R1 — Eligible entries

Each supported language uses its own [**language pack**](../../glossary.md#language-pack). Keep single-word noun, verb and adjective headwords in the requested language. Exclude [**phrases**](../../glossary.md#phrase), proper nouns, entries for [**inflected forms**](../../glossary.md#inflected-form) and nouns without usable **gender** information. A French past participle listed separately as a verb, such as *dit*, belongs to *dire*. Meanings, etymologies and pronunciation data are outside the grammar record.

A source reference to another word can express derivation. A French or German noun with only such references qualifies independently when the dictionary identifies an agent noun, gives its **gender** and supplies its own paradigm. For example, *Lehrer* names someone who teaches. Keep *Lehrer* separately from *lehren*. A reference alone never promotes a gerund, diminutive, plural or [**case**](../../glossary.md#grammatical-case) form.

A [**counterpart**](../../glossary.md#counterpart) is a separate noun [**lexeme**](../../glossary.md#lexeme). Require two distinct noun headwords in the same language with opposite masculine and feminine **genders**. One must explicitly name the other as its gendered alternative. The other must name the first as its alternative or refer back through a dictionary sense. A dependent headword must have its own recorded plural and no evidence that it is only a plural or **case** form. A singular label is compatible. Never infer a missing headword from spelling or translation. Keep independently valid entries even when the relationship is uncertain.

For French verbs, keep ambiguous written alternatives in source order. Exclude a slash-delimited pronunciation alongside a spelling. Exclude a bare alternative only where the same verb record explicitly pairs another spelling in that grammatical group with that pronunciation. Keep spellings with their own pronunciation evidence, even where the two coincide.

## R2 — Lexeme identity and forms

The French examples below show how a headword determines the ID and which grammatical information survives extraction.

| [**Part of speech**](../../glossary.md#part-of-speech) | ID | Fields kept |
| --- | --- | --- |
| Noun | `fr:livre:noun:f` (language, [**lemma**](../../glossary.md#lemma), **part of speech**, **gender**) | **Gender** (masculine, feminine or both) and plurals |
| Verb | `fr:produire:verb` | Simple [**tenses**](../../glossary.md#tense--mood) in every **mood**, present and past participles, [**auxiliary**](../../glossary.md#auxiliary-verb) (*être* or *avoir*), reflexive, reflexive-only, [**irregular**](../../glossary.md#irregular) |
| Adjective | `fr:marocain:adj` | Feminine and plural forms, and **irregular** comparative and superlative (*bon*: *meilleur*, *le meilleur*) |

- **Counterparts** reference one another by stable ID. Keep all verified alternatives once each. Each noun retains its own **gender**, forms and learner [**links**](../../glossary.md#lexeme-link). A shared headword such as *journaliste* remains one entry. Never use the other noun’s forms to complete a paradigm.
- **IDs survive updates.** An ID depends only on these values, so it stays the same as long as Wiktionary keeps the word's **lemma**, **part of speech** and **gender**.
- **Merged entries.** Two Wiktionary entries with the same ID become one [**lexeme**](../../glossary.md#lexeme) with every form from both.
- **Several forms per feature are allowed,** such as two plurals.
- **Compound tenses are left out.** [**Language packs**](../generating-inflected-forms/behaviour.md) build them from the **auxiliary** and the participle.
- **A [reflexive verb](../../glossary.md#reflexive-verb) is one lexeme.** Distinguish required reflexive use from a verb that also has a plain use. A French reflexive-only verb such as *se fier* keeps its recorded pronouns (*me fie*). For a verb with both uses, keep the plain forms (*cherche*) and build the reflexive forms for practice.
- **German reflexive pronouns** depend on [**case**](../../glossary.md#grammatical-case). Keep evidence of plain use and, for reflexive-only verbs, the pronoun **case** where the source establishes it. Keep the grammatical information without storing example sentences. See [German selections](../generating-inflected-forms/behaviour.md#r5--german-selections).

Forms with no recognised [**feature key**](../../glossary.md#feature-key) are omitted and counted. Other forms of the same **lexeme** remain available.
German predicative adjectives do not warn when the spelling is already represented by the lemma, a comparative or superlative, or a recorded stem. Counterpart nouns, diminutives, metadata and compound constructions are deliberate omissions. A past-tense spelling is redundant only after the same lexeme, spelling and grammatical feature is matched across merged entries; a past-participle match does not establish a missing preterite form.
German impersonal verb forms beginning with *es* keep the impersonal construction and any separated prefix. The extraction does not infer first- or second-person forms. Reliable principal-part summaries fill a missing preterite or past participle when no recorded contradictory form exists. A conflicting summary leaves the recorded form unchanged.
A spelling marked proscribed is excluded from the published forms, including when an unqualified conjugation table repeats it. The updater reports the unresolved conflict for review. Valid alternatives remain published.

## R3 — Files and indexes

| File | Contents |
| --- | --- |
| `public/lexicon/<lang>/manifest.json` | Language, publication version, **source date**, **content hash**, source and licence, counts, indexes and file sizes |
| `public/lexicon/<lang>/<version>/<key>.json` | Every **lexeme** whose cleaned **lemma** starts with `<key>`, as a JSON array of complete **lexemes** sorted by ID |

Group **lexemes** by the first two lower-case letters of the normalised **lemma** without accents. *Écrire* goes in `ec.json` and *oasis* in `oa.json`. Split a group over 300 kB once by third letter and record the split in the manifest. Each file contains complete **lexemes** ordered by ID.

A plural may start with different letters from its **lemma**. The plural index points from the normalised plural to any additional files needed to find its **lexemes**. For example, looking up *yeux* must also find *œil*.

## R4 — Publication decision

Compare the completed files and indexes after filtering and merging. Even a change to the index alone matters. Build time, **source date**, attribution and version directory are excluded from the comparison. R6 takes precedence over every outcome below.

| Current publication | Candidate | Outcome |
| --- | --- | --- |
| None | Valid | Publish the first version |
| Date-only version | Same or changed content | Publish once at a fresh URL because devices may have cached different bytes under that date |
| Timestamped version | Same content | Report “No content changes” and the retained version. Leave every file, path and source credit untouched |
| Timestamped version | Changed content | Replace the publication with a newer version |

## R5 — Version order

Only a publication selected by R4 receives a new version. Use UTC with millisecond precision. A timestamp follows a legacy date on the same day. If the clock repeats or goes backwards, use the earliest millisecond that preserves strict ordering. Each version has its own immutable file URLs. A successful replacement retires the previous data directory.

## R6 — Failures and partial input

An automatic build checks the current **source date** and reuses a local extract for that language and date before looking for the full download. On a miss it saves matching records during the build. An explicit local input bypasses this cache. The unreadable-line limit applies to the file read. Never save an empty, incomplete or over-limit extract for reuse.

An unsupported language, invalid **source date**, failed download, unreadable archive or empty result stops publication. Report the reason. An interrupted download can resume.

Skip malformed records, including records missing a word or **part of speech**. Report up to ten examples with line numbers. More than 1% unreadable lines stops publication.

If the existing publication cannot be verified, comparison fails or the candidate cannot be validated or written, report the failure. In every failure above the last good publication remains intact.

## R7 — Changes and coverage

Report unreadable lines and unmapped forms on every completed build, even when the published content is unchanged. Include the most common unmapped tag combinations.

A new publication reports the version, counts by **part of speech**, file count, size and skipped entries. For a replacement, report the numbers added, removed and changed. List every removed ID with any new ID for the same **lemma**, and the first 50 changed IDs with the fields that changed.

Coverage runs even for unchanged content. For every sample CSV in `data/<language>-*/`, apply the [**lookup** cleaning rules](../linking-notes-to-lexemes/behaviour.md#cleaning-rules) to the target text. Count each [**row**](../../glossary.md#row) once. The header is **row** 1.

| Result | Counts as found? |
| --- | --- |
| Single match or several matches | Yes. A hint can rank candidates but cannot turn several into one |
| Text is not a word | No. Count it separately from gaps |
| No match | No. Report the **row** and missing headword |
| Every match conflicts with a **gender** or **part-of-speech** hint | No. Report the **row** and disagreement |

Report unresolved gendered alternatives separately. Count relationship changes even when forms stay identical. Coverage gaps and removals are advisory. A device [flags a removed **lexeme**](../linking-notes-to-lexemes/behaviour.md#e14-linked-lexeme-no-longer-in-the-lexicon) and preserves the learner’s [**link**](../../glossary.md#lexeme-link).

## Decisions

- A manual build keeps the multi-gigabyte download out of CI. The generated publication ships with the app.
- Two-letter groups keep file names readable during review. Splitting limits large downloads.
- Keeping the source credit with unchanged output preserves the provenance of the published files. Other sources such as Lefff or Morphalou can be reconsidered if coverage is poor.

## Acceptance examples

| Rules | Input | Expected outcome |
| --- | --- | --- |
| R1, R2 | First French build with *livre* in both **genders**, a second masculine entry, a verb, an adjective, a German noun, a **phrase** and a form-of entry | Four **lexemes**. Merge the masculine forms and keep the feminine noun separate |
| R2 | *se fier* with only reflexive use, *chercher* with both uses, a German **reflexive verb** with dative evidence | Keep *me fie*, the plain *cherche* and the German **case** evidence respectively. Omit and count an unmapped form |
| R3 | A 301 kB group starting with *re* and a plural stored outside its usual group | Record the split, sort each resulting file and include the additional plural **lookup** key |
| R4, R5 | Rebuild a date-only French publication twice with identical output, then use a newer dump with the same output | Only the first rebuild changes URLs. The next two preserve all bytes and paths, including attribution |
| R4, R5 | At `09:15:30.000Z` correct one spelling without changing its byte length. Repeat the clock for an index-only correction, then move it back an hour for another change | Versions on that day end in `.000Z`, `.001Z`, `.002Z`. Each has a distinct hash and directory. German stays untouched |
| R6 | One malformed line in 100, then two in 100, with valid headwords elsewhere | Skip and report the first. Reject the second build |
| R6 | Build French twice for one date, then select a newer date | The second build reads the French extract without the full download. The newer date uses a separate source. |
| R6 | Unknown language, invalid date, interrupted download, truncated gzip, no eligible entries, corrupted baseline, invalid candidate or failed write | Each reports its cause and leaves the previous files intact |
| R4, R6, R7 | Rebuild with one malformed line in 100 and one unmapped form that leave the output unchanged | Report both warnings and “No content changes”. Keep all published files untouched |
| R7 | One addition and one removal with the same **lemma**, plus one changed plural | Report one of each, pair the IDs and identify the changed plural |
| R7 | French sample of 71 [**notes**](../../glossary.md#note) including *la livre* | 57 found, including 13 with several matches. Count 11 non-words, 3 missing and 0 disagreements |
| R1 | *peux* and *pø* occur together and another entry pairs *peux* with */pø/*. | Keep only *peux*. Keep *va* with */va/* and alternatives without corroborating evidence. |
| R7 | **Row** 43 has a feminine hint and only a masculine match | Report the disagreement on **row** 43. Publication succeeds |
| R1, R2 | *artisan* lists *artisane*, which refers back and lists *artisanes* | Publish both with reciprocal IDs. Keep *artisans* and *artisanes* as their respective plurals only. |
| R1, R2 | *Lehrer* derives from *lehren*, *Lehrerin* refers back | Publish both nouns and their own plurals. Exclude *Lehrern* and *Lehrerinnen* as headwords. |
| R1, R2, R7 | *vendeur* explicitly lists two verified alternatives and one missing entry | Publish both verified pairs in either source order. Report the missing entry. |
| R1, R2 | *étudiante* has a singular label and its own plural. *journaliste* has both **genders** | Retain *étudiante* with verified *étudiant*. Never create a self-reference for *journaliste*. |
| R3, R6 | A **counterpart** ID is missing, mismatched or one-sided | Reject the publication before replacement. Older entries without relationships remain valid. |
