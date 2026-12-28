# Linking notes to lexemes

Status: current. [Behaviour](behaviour.md).

## Boundaries and design

| Layer | Responsibility | Paths |
| --- | --- | --- |
| Core `core/lexicon` | Share [**lexeme**](../../glossary.md#lexeme) IDs, normalisation and file keys with the [publisher](../publishing-lexicons/implementation.md). Rank by accent match, grammatical compatibility and ID. | J3–J5, E13 |
| Core `core/grammar` | Each [**language pack**](../../glossary.md#language-pack) supplies cleaning rules and recorded plural keys for [**lookup**](../../glossary.md#lexeme-lookup). | J3–J5, E13 |
| Core [**events**](../../glossary.md#event) | `noteLinked { noteId, lexemeId, side: 'target', via: 'person' \| 'import' }`, `noteUnlinked { noteId }`, `noteLinkDeclined { noteId }`. Replay keeps the latest one per [**note**](../../glossary.md#note), and deleting a **note** drops its [**link**](../../glossary.md#lexeme-link). Validation requires the **note** to exist and the **lexeme** ID to be well formed. It does not require the **lexeme** to be in the [**lexicon**](../../glossary.md#lexicon). Undo is the inverse **event**, so the log stays append-only. | J3–J5, E10, E11 |
| Core [**port**](../../glossary.md#port) `core/ports/Lexicon.ts` | `manifest(lang)`, `candidates(lang, cleaned)` and `lexeme(id)` return a versioned `LexiconResult` or an expected `offline` or `unavailable` result. `currentManifest(lang)` reads the last validated manifest in memory. | J3, J4, J6, E6, E7 |
| Infra `infra/lexicon` | A fetch [**adapter**](../../glossary.md#adapter) keeps the manifest per session and uses network first, falling back to the last one. It fetches files under the version path; on a 404 it refetches the manifest once and retries. If the retry finds a newer manifest, the checker restarts the pass once against that version, using the validated file already in memory. It validates file shape. Tests stub the network behind the same **adapter**. | J6, E7, E15 |
| Storage | New stores. `savedLexemes`, keyed by ID: `{ lexeme, version, inLexicon }`. `lexiconChecks`, keyed by **note** ID: `{ version, cleanedText, candidateIds, candidates }`. Ranked candidates include forms so linking works offline without relying on the HTTP cache. Checks with IDs alone are filled in on the next online pass. This duplicates grammar for repeated words but keeps each check atomic. The cleaned text includes the [**lemma**](../../glossary.md#lemma) and hints so an [**article**](../../glossary.md#article) edit can change the candidate order. Database version 2 adds only these stores. Refresh writes reject older versions. In the same transaction as a check write, the app verifies that the current **note** still has the same cleaned **lemma** and hints. It skips a stale result if another window edited or deleted the **note**. A [**phrase**](../../glossary.md#phrase) can discard a check only while the **note** is still a **phrase**. Link **events** are written in the same transaction as their [**saved lexeme**](../../glossary.md#saved-lexeme). Each refresh write is a separate transaction. A deferred pass keeps its pending counts under a separate per-language key in the settings store, outside the user settings record and [**backups**](../../glossary.md#backup). Completion consumes the counts for that version. | J3, J6, E8, E9, E15 |
| [**Service worker**](../../glossary.md#service-worker) | Runtime cache-first for `lexicon/*/<version>/*.json`, network-first for `manifest.json`. **Lexicon** files are never precached: `globIgnores: ['lexicon/**']` in the Workbox options. Old-version entries are removed after a [**lexicon update**](../../glossary.md#lexicon-update). | J3, J6 |
| **Lexicon** [**module**](../../glossary.md#module) `modules/lexicon` | Draft lookup uses the existing candidate service and discards late responses. A shared modal presents choices on Add, Edit and Link words. Background checker: runs after an online start and after **note** add, edit or [**import**](../../glossary.md#import--export), checks only stale or unchecked **notes**, and never blocks capture. Also the Link words [**sub-page**](../../glossary.md#sub-page) and the Word section, which Edit **note** embeds through the **module**'s public API, the [**Library**](../../glossary.md#library) prompt, and the Lexicons list on Data with one list item per language and a shared check button outside the live region. | J3, J5, J6, E6, E13, E14, E17 |
| **Note** **import** | [**Import** planning and saving](../note-importing/implementation.md) use the **lexicon** **port** and the same cleaning and ranking rules as the **Library**. The atomic batch includes **import** **link** **events**, **saved lexemes** and completed checks for all looked-up words, including conflicting single candidates. | J4, E7, E12, E17, E19 |
| **Backup** and [**restore**](../../glossary.md#restore) | **Backup** format version 2 adds `savedLexemes`. Version 1 is still read. **Restore** adds missing or older **saved lexemes** in the same commit. Purge also clears both new stores. | J7, E16 |

Report unexpected fetch, parse and storage errors through [reportError](../../../src/shared/reportError.ts). `offline`, a stale **link** and conflicts are expected outcomes and are not reported.

## J4 selection and evidence

Keep publication coverage and manual ranking independent of automatic selection. Return an explicit selected **lexeme** ID or a reason alongside the full ranked list. Pass that ID through preview, confirmation and atomic capture. Never commit the first ranked candidate by position. Use the same evidence and version for interpretation and selection. Associate each check with the final output identity, including distinct outputs of one source record.

The **language pack** distinguishes explicit constraints from inferred ranking evidence. Resolve [explicit and inferred grammar](../note-importing/behaviour.md#explicit-and-inferred-grammar) before ranking. Use only stored explicit values for exclusion. Compare each supplied property as supported, contradicted or unknown. Exclude only contradictions for automatic selection. Use recorded forms for number and French adjective verification. For German, preserve mixed reflexive usage and derive separability only from reliable template or conjugation evidence. A separable verb with a joined imperative such as `übersetzt` alongside `setzt über` supports both uses. Joined subordinate forms such as `anfängt` alone do not establish mixed use. Missing tags alone prove neither negative. Keep these properties within the verb paradigm. Literal expressions bypass automatic selection on subsequent checks too. Preserve manual access to alternatives.

## Published files

Use the [manifest and file layout](../publishing-lexicons/implementation.md#published-files-r3) to select the **lemma** file and any additional files for a recorded plural. Read all matches from one version. An incomplete read fails the entire **lookup**.

Both [**lexicon version**](../../glossary.md#lexicon-version) formats, fixed-width UTC timestamps and legacy dates, sort chronologically as strings. A timestamp follows a date with the same day. Remove colons only in directory names. J6 compares complete versions for refresh and cache eviction. J7 preserves both formats through **backup** and **restore**. Test the transition with a controlled clock, stale caches and mixed **backups**.

## Cost and limits

- **Device:** a first check of 72 **notes** fetches about 50 files, roughly 200 kB compressed. A full vocabulary of 1,000 **notes** approaches the whole **lexicon**, 2.2 MB compressed, fetched once. A **saved lexeme** is 1–2 kB.
- **Background work:** only after an online start, a **note** change or a **lexicon update**, and only for stale **notes**.

## Documents to update

- [Glossary](../../glossary.md) and [spec index](../README.md) cover the **lexicon** terms and the responsibilities of `core/lexicon`, `infra/lexicon` and `modules/lexicon`.
- [File formats](../file-formats/implementation.md): **backup** version 2.
- Specs for [**note** importing](../note-importing/behaviour.md), [**note** editing](../note-editing/behaviour.md), [app navigation](../app-navigation/behaviour.md) (the Link words **sub-page** and the Lexicons panel), [**backup**](../backup-data/behaviour.md), [**restore**](../restore-backup/behaviour.md) and [purge](../purge-local-data/behaviour.md).

## Verification

| Scenarios | Tests |
| --- | --- |
| 3c, 8, 9 | Check startup and manual refresh against cached date-only files in the built [**PWA**](../../glossary.md#pwa). Verify that the **service worker** excludes **lexicons** from precaching. Exercise mixed versions and stale **restores** in `tests/saved-lexeme-backup.test.ts`. |
| 24, 25 | `tests/lexicon.test.ts` covers **lookup** cleaning and ranking. Check that plural choices survive reopening. |
| 4, 5, 7, 14, 15, 19 | `tests/link-words.test.ts` checks replay, undo and deletion. Component tests for Link words and the Word section, keyboard only, covering the distinction between skipping for a visit and declining a **note** (E20, E11), focus after each action, failing writes and a second-window conflict. |
| 6, 12, 13, 18, 21–23 | Exercise the [**import** scenarios](../note-importing/behaviour.md#acceptance-scenarios). Verify the controlled J4 counts, offline **Library** choices, stale replies and rollback of the entire batch. |
| 8, 13, 16, 17 | `tests/fetch-lexicon.test.ts` and `tests/lexicon-refresh.test.ts` cover file selection and reuse, failed reads, the version 1 database upgrade, removed IDs and partial refreshes. |
| 8, 12, 17 | `tests/background-lexicon.test.ts` exercises the browser services with fake [**IndexedDB**](../../glossary.md#indexeddb--dexie) and stubbed fetches. It covers a deployment during **lookup**, failure and retry, edits, offline capture, batch **import**, grading and the next online start. |
| 9 | Round-trip a version 2 **backup** and **restore** it onto an empty database offline. Read a version 1 **backup**. |
| 17, 18 | `tests/lexicons-panel.test.ts` checks offline retry, keyboard focus, repeated presses and the absence of the panel and requests for Spanish. Linking controls are covered with their own journeys. |

For scenarios 26–29, test an eligible second-ranked ID through save and offline replay, all excluded, unknown properties, mixed senses, verified and missing French forms, separately linked noun outputs and literal fallback. Assert manual ranking and publication coverage retain all candidates. Check that only the linked **lexeme** supplies exercise forms.
