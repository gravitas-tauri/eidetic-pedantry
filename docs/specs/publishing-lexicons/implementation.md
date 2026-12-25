# Publishing lexicons

Status: current. [Behaviour](behaviour.md).

## Boundaries and design

### Source and extraction (R1, R2, R6)

`scripts/lexicon-update.ts` runs outside the app and CI. Node strips types and `scripts/resolve-ts.mjs` resolves imports so the builder can reuse the [**language packs**](../../glossary.md#language-pack), [**lexicon**](../../glossary.md#lexicon) model and CSV parser. The [**source date**](../../glossary.md#source-date) selects a reusable download from kaikki.org or identifies a local file. See the [build instructions](../../../data-src/README.md) for commands, download recovery and licensing.

Check `data-src/<language>-wikextract-data-<date>.jsonl.gz` before the raw dump. On a miss, stream complete records with matching top-level `lang_code` in input order to a temporary gzip alongside conversion. Include skipped entries so later builds can apply different extraction rules. Rename only after input validation and a non-empty result. Skip caching when the subset itself would exceed the unreadable-line limit. Validate cached inputs like explicit files. Test reuse, isolation by language and date, overrides and failure cleanup in `tests/lexicon-update.test.ts`.

Stream gzip through `node:zlib` and `node:readline`. The gzip checksum detects corruption. Parse lines mentioning the requested language and check other lines for JSON object boundaries so a broken file counts towards the 1% limit. Filter by language, [**part of speech**](../../glossary.md#part-of-speech), headword status and spaces. **Language packs** in `core/grammar` convert records. `core/lexicon` builds IDs and merges records.

For French and German nouns, inspect `fr-noun` or `de-noun` templates, exact gender-only form labels, sense tags and `form_of` references. Keep the ordinary filter for inflection-only senses. Require explicit `agent` evidence and independent noun forms for agent nouns. Exclude plural and grammatical case references from promotion. Buffer only converted candidates and compact evidence. Resolve exact opposite-gender IDs after streaming, before canonicalisation and plural indexing. Report unresolved alternatives without synthesising a word. Memory grows with candidate nouns and relationship evidence.

Optional `counterparts` lists contain sorted unique [**counterpart**](../../glossary.md#counterpart) IDs. Merge by union. Check shape and language on read and check reciprocal membership across all staged files before replacement. Include changes in comparison and hashing. No additional device fetch is needed.

For each French verb record, index explicit spelling and IPA pairs and group conjugation entries by their sorted tags. Compare alternatives within each group against that record’s index before mapping forms. Protect explicit spellings and require a surviving spelling before excluding a pronunciation. Both passes use the current record in memory and preserve source order. Character membership alone cannot distinguish *va* from its pronunciation.

French [**feature keys**](../../glossary.md#feature-key):

- **Nouns:** `pl`.
- **Adjectives:** `f.sg`, `m.pl`, `f.pl`, `pl`, `m.sg.vowel` (*bel*), and `comp` and `sup` for the [**irregular**](../../glossary.md#irregular) comparatives and superlatives Wiktionary lists (*meilleur*, *le meilleur*, *pire*, *moindre*).
- **Verbs:** `<mood>.<tense>.<person>.<number>`, such as `ind.pres.1.pl`. The [**moods**](../../glossary.md#tense--mood) are `ind`, `sub`, `cond` and `imp`, and the **tenses** are `pres`, `impf`, `phist` and `fut`. Participles are `ptcp.pres` and `ptcp.past`.

Tags include `reflexive`, `reflexive-only`, `aux:avoir`, `aux:etre`, `irregular` and `plural-only`. Wiktionary tags the cells of a reflexive table `reflexive`. A reflexive-only verb, such as *se fier*, keeps those forms with the pronoun (*me fie*). Many verbs add a reflexive table (*se chercher*) to the plain one: those forms are dropped, and the verb is tagged `reflexive`. Verb entries built on a `fr-past participle` head template (*dit*, *accusé*) are skipped as inflected-form entries. Noun [**gender**](../../glossary.md#gender) comes from the `fr-noun` head template, falling back to sense tags. A noun's feminine counterpart, such as *artisane*, is its own [**lexeme**](../../glossary.md#lexeme) and is not kept as a form.

Classify French reflexive infinitives even when tagged both `infinitive` and `reflexive`. A separate plain infinitive or plain [**conjugation**](../../glossary.md#conjugation) rules out exclusive reflexive use. Ignore compound infinitives when making this decision.

For German, inspect each verb sense before combining its tags. Mark mixed use with `reflexive` and `plain-use`. Mark exclusively reflexive senses with `reflexive-only`. Retain `reflexive:acc` or `reflexive:dat` from explicit [**case**](../../glossary.md#grammatical-case) tags, a matching first or second [**person**](../../glossary.md#grammatical-person) singular pronoun after a recorded finite verb, or an example beginning with *ich* or *du*, a matching recorded finite verb and the corresponding unambiguous pronoun. Retain conflicting evidence so generation can decline the question. When merging records, a plain entry rules out exclusive reflexive use. Share the existing string tag format with saved copies and [**backups**](../../glossary.md#backup).

Data files are deterministic. Entries are sorted by ID and keys are sorted. An [**inflected form**](../../glossary.md#inflected-form) whose tags have no **feature key** is left out and counted. The summary lists the most common unmapped tag sets, so the mapping can be extended rather than silently losing data. Failing the whole update for one odd table cell would block every update.
For German, suppress predicative adjective warnings only when the spelling matches the lemma, a recorded comparative or superlative, or a stem established by a complete degree table. Ignore counterpart-noun, diminutive, metadata and compound-construction tags; keep other unknown tag combinations in the grouped warning.
Parse German `head_templates` principal-part summaries from the source expansion. Fill a missing preterite or past participle only when the summary is unambiguous and no recorded form contradicts it. Use a summary-matching bare preterite or past-participles entry to suppress the corresponding warning, but never use a past-participle match as evidence for a missing preterite.
Recognise an impersonal verb form beginning with *es* for the third-person singular present or preterite feature. Preserve the full spelling and separated prefix, and persist an impersonal tag so generation uses *es* without inferring other persons.
Treat a `proscribed` form as unavailable. Merge records before publication so a qualifier or an unqualified table entry wins consistently in either input order: if the qualifier and another entry conflict, keep the disputed spelling out and report the conflict. Valid variants continue to merge.

### Published files (R3)

```text
public/lexicon/fr/manifest.json
  { "language": "fr", "version": "2026-11-02T09:15:30.000Z",
    "sourceDate": "2026-10-01", "contentHash": "sha256:…",
    "source": "kaikki.org raw-wiktextract-data, enwiktionary dump 2026-10-01",
    "licence": "CC BY-SA 4.0 (Wiktionary contributors, via Wiktextract and kaikki.org)",
    "counts": { "noun": …, "verb": …, "adj": … },
    "split": ["re", …],
    "files": { "oa": 3120, "re-a": 210000, … } }
public/lexicon/fr/2026-11-02T091530.000Z/oa.json
  [
  {"id":"fr:oasis:noun:f","lemma":"oasis","pos":"noun","gender":"f","forms":{"pl":["oasis"]},"tags":[]}
  ]
```

The manifest maps file keys to byte lengths. `split` tells `lexiconFileName` which prefixes need a third letter. `pluralFiles` maps normalised plurals to additional file keys. Serialise one **lexeme** per line to keep changes readable in Git.

### Comparison and replacement (R4–R6)

`scripts/lexicon-publication.ts` verifies the current manifest and reads its files, checking shape, byte lengths, counts and any recorded digest. Only an absent language directory counts as a first publication.

Compute the [**content hash**](../../glossary.md#content-hash) from the sorted split keys and plural index entries, then the ordered relative file names and contents, with SHA-256. Prefix each field with its UTF-8 byte length and a delimiter. A matching digest ends publication before version allocation. A legacy manifest has no digest.

Use the later of the clock reading and the previous timestamp plus one millisecond, or midnight on the previous date for a legacy version. `core/lexicon/version.ts` validates canonical dates and timestamps and removes colons for paths. [Device refresh](../linking-notes-to-lexemes/implementation.md#published-files) uses the same encoding.

Write the manifest and files to `public/lexicon/.<lang>-new-<pid>`. Verify them with the same reader before renaming the target aside. Restore the target if the replacement rename fails. Remove the retired directory after success.

### Reporting (R7)

Report unreadable lines and unmapped forms from the current extract before the unchanged-content check. These warnings do not contribute to the **content hash**.

Compare **lexemes** by ID and group additions by [**lemma**](../../glossary.md#lemma) to show replacements beside removals. Check sample CSVs against the generated **lexemes** using the same **language pack** as the app. Coverage results do not participate in the hash.

## Cost and limits

- **[Lexicon update](../../glossary.md#lexicon-update):** one streaming pass over the source. Verification reads the previous and staged publications. Memory scales with the language’s **lexemes**, serialised files and indexes.
- **Lexicon update, measured** on French from dump `2026-10-01` (3.1 GB compressed, about 11 million lines): the download, then under 2 minutes of reading on a laptop.
- **Published size, measured** for the October 2026 extract. French has 72,757 **lexemes** in 662 files (19.6 MB). German has 85,567 in 905 files (31.2 MB). A file split by third letter can still exceed 300 kB.
- **Unmapped forms, measured:** 18 **inflected forms** are left out: obsolete, rare or dated adjective forms (*foux*, *châtaine*), and two compound forms of the defective verb *messeoir*.

## Documents to update

Keep the [build instructions](../../../data-src/README.md), [glossary](../../glossary.md), [spec index](../README.md), [device refresh](../linking-notes-to-lexemes/implementation.md) and [**inflected form** generation](../generating-inflected-forms/implementation.md) consistent with the published format.

## Verification

- **R1–R3, R7.** `tests/lexicon.test.ts` covers source mapping, IDs, merging, file selection, splitting, diffs and coverage. Check recorded reflexive forms against `tests/inflectedForms.test.ts`.
- **R1–R7.** `tests/lexicon-update.test.ts` uses small gzip fixtures, a stubbed download and a controlled clock. Check resume, reporting, identical rebuilds, legacy transition, same-size and index-only corrections, clock reversal and preservation of the previous publication on failure.
- **R3–R5.** For a real publication, review counts, sizes and sample coverage. Verify the built [**PWA**](../../glossary.md#pwa) fetches the new directory with an older copy already cached.

- **R1–R3, R6, R7.** Test opposite source orders, multiple alternatives, missing targets, independent plurals, derived agents, plural and case exclusions, invalid references and unchanged rebuilds. Rerun both sample imports against the published files.
