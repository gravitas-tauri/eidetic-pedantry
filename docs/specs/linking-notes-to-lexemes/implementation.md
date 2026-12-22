# Linking notes to lexemes

Status: planned. [FD-18 #23](https://github.com/gravitas-tauri/eidetic-pedantry/issues/23) · [FD-24 #100](https://github.com/gravitas-tauri/eidetic-pedantry/issues/100) · [UC-14 #39](https://github.com/gravitas-tauri/eidetic-pedantry/issues/39) · [UC-41 #102](https://github.com/gravitas-tauri/eidetic-pedantry/issues/102) · [FD-25 #101](https://github.com/gravitas-tauri/eidetic-pedantry/issues/101) · [Behaviour](behaviour.md) · [Layer boundaries](../../development/layer-boundaries.md)

## Increments

Each increment is one issue and one pull request, and leaves the app working. The spec stays `planned` until the last increment is merged. The status column says which parts the code matches.

| # | Issue | Delivers | Journeys and paths | Status |
| --- | --- | --- | --- | --- |
| 1 | [FD-18 #23](https://github.com/gravitas-tauri/eidetic-pedantry/issues/23) | Lexicon update script, French cleaning rules, coverage check, first published French lexicon | J1, J2, E1–E5 | current |
| 2 | [FD-24 #100](https://github.com/gravitas-tauri/eidetic-pedantry/issues/100) | Lexicon port and adapter, background checks, saved lexemes, lexicon updates on device, the Lexicons panel on Data | J6, E6, E7, E15, E17 | current |
| 3 | [UC-14 #39](https://github.com/gravitas-tauri/eidetic-pedantry/issues/39) | Link events, Link words sub-page, Library prompt, the Word section on Edit note | J3, J5, E8–E11, E13, E14, E18 | current |
| 4 | [UC-41 #102](https://github.com/gravitas-tauri/eidetic-pedantry/issues/102) | Auto-link at import | J4, E7, E12, E17, E19 | current |
| 5 | [FD-25 #101](https://github.com/gravitas-tauri/eidetic-pedantry/issues/101) | Saved lexemes in backup and restore, and purge | J7, E16 | planned |

The [note grammar and plural lookup work (#114)](https://github.com/gravitas-tauri/eidetic-pedantry/issues/114) covers J1, J3–J5 and scenarios 24–25 independently of FD-25.

## Boundaries and design

| Layer | Responsibility | Paths |
| --- | --- | --- |
| Script `scripts/lexicon-update.ts` | Run as `npm run lexicon:update -- <lang>`. Node 22.18 or later strips types itself, and `scripts/resolve-ts.mjs` resolves the app's extensionless imports, so the script reuses `core/lexicon`, `core/model` and the CSV parser without a new dependency. Reads the dump date from kaikki.org and downloads with resume to `data-src/`. Streams the gzip with `node:zlib` and `node:readline`, parsing only lines that mention the language, so memory holds only kept lexemes. Every other line must still be one whole JSON object (`{…}`) or it counts towards the 1% unreadable limit (E2), so a wrong or broken file cannot pass as other languages. gzip's checksum catches corrupted bytes (E1). Filters on `lang_code`, `pos`, form-of senses and spaces. Writes to a staging folder (`public/lexicon/.<lang>-new-<pid>`) and swaps it in only on success. Then diffs against the previous version and runs the coverage check on `data/<lang>-*/*.csv`. Never runs in `npm run build` or CI. | J1, J2, E1–E5 |
| Core `core/lexicon` | Pure, shared by the script and the app. Covers the `Lexeme` type and feature keys, ID building and merging, lemma normalisation and file keys, version diffs, and ranking by accent match, grammatical compatibility and ID. | J1–J5, E4, E13 |
| Core `core/grammar` | Each pack implements `LanguagePack` in its own directory and registers once in `index.ts`. The French pack owns grammar choices, extraction, lookup cleaning, recorded plural keys and Wiktextract conversion. Future generators belong in that same directory. | J1–J5, E4, E13 |
| Core events | `noteLinked { noteId, lexemeId, side: 'target', via: 'person' \| 'import' }`, `noteUnlinked { noteId }`, `noteLinkDeclined { noteId }`. Replay keeps the latest one per note, and deleting a note drops its link. Validation requires the note to exist and the lexeme ID to be well formed. It does not require the lexeme to be in the lexicon. Undo is the inverse event, so the log stays append-only. | J3–J5, E10, E11 |
| Core port `core/ports/Lexicon.ts` | `manifest(lang)`, `candidates(lang, cleaned)` and `lexeme(id)` return a versioned `LexiconResult` or an expected `offline` or `unavailable` result. `currentManifest(lang)` reads the last validated manifest in memory. | J3, J4, J6, E6, E7 |
| Infra `infra/lexicon` | A fetch adapter keeps the manifest per session and uses network first, falling back to the last one. It fetches files under the version path; on a 404 it refetches the manifest once and retries. If the retry finds a newer manifest, the checker restarts the pass once against that version, using the validated file already in memory. It validates file shape. Tests stub the network behind the same adapter. | J6, E7, E15 |
| Storage | New stores. `savedLexemes`, keyed by ID: `{ lexeme, version, inLexicon }`. `lexiconChecks`, keyed by note ID: `{ version, cleanedText, candidateIds, candidates }`. Ranked candidates include forms so linking works offline without relying on the HTTP cache. Checks with IDs alone are filled in on the next online pass. This duplicates grammar for repeated words but keeps each check atomic. The cleaned text includes the lemma and hints so an article edit can change the candidate order. Database version 2 adds only these stores. Refresh writes reject older versions. In the same transaction as a check write, the app verifies that the current note still has the same cleaned lemma and hints. It skips a stale result if another window edited or deleted the note. A phrase can discard a check only while the note is still a phrase. Link events are written in the same transaction as their saved lexeme. Each refresh write is a separate transaction. A deferred pass keeps its pending counts under a separate per-language key in the settings store, outside the user settings record and backups. Completion consumes the counts for that version. | J3, J6, E8, E9, E15 |
| Service worker | Runtime cache-first for `lexicon/*/<version>/*.json`, network-first for `manifest.json`. Lexicon files are never precached: `globIgnores: ['lexicon/**']` in the Workbox options. Old-version entries are removed after a lexicon update. | J3, J6 |
| Lexicon module `modules/lexicon` | Background checker: runs after an online start and after note add, edit or import, checks only stale or unchecked notes, and never blocks capture. Also the Link words sub-page and the Word section, which Edit note embeds through the module's public API, the Library prompt, and the Lexicons panel on Data. | J3, J5, J6, E6, E13, E14, E17 |
| Note import | [Import planning and saving](../note-importing/implementation.md) use the lexicon port and the same cleaning and ranking rules as the Library. The atomic batch includes import link events, saved lexemes and completed checks for all looked-up words, including conflicting single candidates. | J4, E7, E12, E17, E19 |
| Backup and restore | Backup format version 2 adds `savedLexemes`. Version 1 is still read. Restore adds missing or older saved lexemes in the same commit. Purge also clears both new stores. | J7, E16 |

Report unexpected fetch, parse and storage errors through [reportError](../../../src/shared/reportError.ts). `offline`, a stale link and conflicts are expected outcomes and are not reported.

## Published files

```text
public/lexicon/fr/manifest.json
  { "language": "fr", "version": "2026-10-01",
    "source": "kaikki.org raw-wiktextract-data, enwiktionary dump 2026-10-01",
    "licence": "CC BY-SA 4.0 (Wiktionary contributors, via Wiktextract and kaikki.org)",
    "counts": { "noun": …, "verb": …, "adj": … },
    "split": ["re", …],
    "files": { "oa": 3120, "re-a": 210000, … } }
public/lexicon/fr/2026-10-01/oa.json
  [
  {"id":"fr:oasis:noun:f","lemma":"oasis","pos":"noun","gender":"f","forms":{"pl":["oasis"]},"tags":[]}
  ]
```

`split` lists the two-letter keys whose file was split by the third letter, so the app knows which name to fetch (`lexiconFileName`). The manifest maps only normalised plurals stored outside their usual file to additional file keys. The builder indexes recorded forms once. Plural lookup scans only the indicated files from one version and fails the whole lookup on an incomplete read. Each file holds one lexeme per line, so a lexicon update reads well as a diff.

Feature keys:
- **Nouns:** `pl`.
- **Adjectives:** `f.sg`, `m.pl`, `f.pl`, `pl`, `m.sg.vowel` (*bel*), and `comp` and `sup` for the irregular comparatives and superlatives Wiktionary lists (*meilleur*, *le meilleur*, *pire*, *moindre*).
- **Verbs:** `<mood>.<tense>.<person>.<number>`, such as `ind.pres.1.pl`. The moods are `ind`, `sub`, `cond` and `imp`, and the tenses are `pres`, `impf`, `phist` and `fut`. Participles are `ptcp.pres` and `ptcp.past`.

Tags: `reflexive`, `reflexive-only`, `aux:avoir`, `aux:etre`, `irregular` and `plural-only`. Wiktionary tags the cells of a reflexive table `reflexive`. A reflexive-only verb, such as *se fier*, keeps those forms with the pronoun (*me fie*). Many verbs add a reflexive table (*se chercher*) to the plain one: those forms are dropped, and the verb is tagged `reflexive`. Verb entries built on a `fr-past participle` head template (*dit*, *accusé*) are skipped as inflected-form entries. Noun gender comes from the `fr-noun` head template, falling back to sense tags. A noun's feminine counterpart, such as *artisane*, is its own lexeme and is not kept as a form.

Output is deterministic: entries are sorted by ID, keys are sorted, and the only date is the version. An inflected form whose tags have no feature key is left out and counted. The summary lists the most common unmapped tag sets, so the mapping can be extended rather than silently losing data. Failing the whole update for one odd table cell would block every update.

`data-src/README.md` records the source URL, how to resume a download, and the licence. `.gitignore` excludes everything in `data-src/` except the README, and the staging folders.

## Cost and limits

- **Lexicon update:** one streaming pass. Only lines that mention the language are parsed, and memory holds only the kept lexemes.
- **Lexicon update, measured** on French from dump `2026-10-01` (3.1 GB compressed, about 11 million lines): the download, then under 2 minutes of reading on a laptop.
- **Published size, measured:** 70,600 French lexemes in 650 files. That's 19.2 MB, or 2.2 MB compressed, committed to git. Files are split above 300 kB, but a split file can still be larger: `de-s` is 353 kB and `co-n` 306 kB. The median file is 4.7 kB.
- **Unmapped forms, measured:** 18 inflected forms are left out: obsolete, rare or dated adjective forms (*foux*, *châtaine*), and two compound forms of the defective verb *messeoir*.
- **Device:** a first check of 72 notes fetches about 50 files, roughly 200 kB compressed. A full vocabulary of 1,000 notes approaches the whole lexicon, 2.2 MB compressed, fetched once. A saved lexeme is 1–2 kB.
- **Background work:** only after an online start, a note change or a lexicon update, and only for stale notes.

## Documents to update

- [Glossary](../../glossary.md) and [spec index](../README.md) cover the lexicon terms and the responsibilities of `core/lexicon`, `infra/lexicon` and `modules/lexicon`.
- [File formats](../file-formats/implementation.md): backup version 2 (increment 5).
- Specs for [note importing](../note-importing/behaviour.md), [note editing](../note-editing/behaviour.md), [app navigation](../app-navigation/behaviour.md) (the Link words sub-page and the Lexicons panel), [backup](../backup-data/behaviour.md), [restore](../restore-backup/behaviour.md) and [purge](../purge-local-data/behaviour.md), each in the increment that changes it.

## Verification

| Scenarios | Tests |
| --- | --- |
| 1–3, 10, 11, 24, 25 | `tests/lexicon.test.ts` covers mapping real-shaped Wiktextract records, feature keys, IDs, merging, file names, splitting, the diff, the cleaning rules on the sample CSV's cases, ranking and coverage. `tests/lexicon-update.test.ts` runs the script on small gzipped extracts written by each test. It checks exact output, byte-identical reruns, coverage lines, the change report, and downloading and resuming with a stubbed `fetch`. Each failure asserts `public/lexicon/` is unchanged. |
| 4, 5, 7, 14, 15, 19 | `tests/link-words.test.ts` checks replay, undo and deletion. Component tests for Link words and the Word section, keyboard only, covering the distinction between skipping for a visit and declining a note (E20, E11), focus after each action, failing writes and a second-window conflict. |
| 6, 12, 13, 18, 21–23 | Exercise the [import scenarios](../note-importing/behaviour.md#acceptance-scenarios). Verify the sample counts, offline Library choices, stale replies and rollback of the entire batch. |
| 8, 13, 16, 17 | `tests/fetch-lexicon.test.ts` and `tests/lexicon-refresh.test.ts` cover file selection and reuse, failed reads, the version 1 database upgrade, removed IDs and partial refreshes. |
| 8, 12, 17 | `tests/background-lexicon.test.ts` exercises the browser services with fake IndexedDB and stubbed fetches. It covers a deployment during lookup, failure and retry, edits, offline capture, batch import, grading and the next online start. |
| 9 | Round-trip a version 2 backup and restore it onto an empty database offline. Read a version 1 backup. |
| 17, 18 | `tests/lexicons-panel.test.ts` checks offline retry, keyboard focus, repeated presses and the absence of the panel and requests for Spanish. Linking controls are covered with their own journeys. |
| J1 for real | Manual, increment 1: update French from the current extract, record the summary and sizes under Cost and limits, and attach the coverage report to the pull request. A production build checks that `dist/sw.js` precaches no lexicon file. |
