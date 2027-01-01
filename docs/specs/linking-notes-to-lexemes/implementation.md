# Linking notes to lexemes

Status: current. [Behaviour](behaviour.md).

## Boundaries and design

| Layer | Responsibility | Paths |
| --- | --- | --- |
| Core `core/lexicon` | Share [**lexeme**](../../glossary.md#lexeme) IDs, normalisation and file keys with the [publisher](../publishing-lexicons/implementation.md). Rank by accent match, grammatical compatibility and ID. | Word selection and import |
| Core `core/grammar` | Each [**language pack**](../../glossary.md#language-pack) supplies cleaning rules and recorded plural keys for [**lookup**](../../glossary.md#lexeme-lookup). | Word selection and import |
| Core [**events**](../../glossary.md#event) | `noteLinked { noteId, lexemeId, side: 'target', via: 'person' \| 'import' }`, `noteUnlinked { noteId }`, `noteLinkDeclined { noteId }`. Replay keeps the latest one per [**note**](../../glossary.md#note), and deleting a **note** drops its [**link**](../../glossary.md#lexeme-link). Validation requires the **note** to exist and the **lexeme** ID to be well formed. It does not require the **lexeme** to be in the [**lexicon**](../../glossary.md#lexicon). Automatic matches found outside manual entry use `via: 'import'`. The app never displays `via`. **Clear choice**, and Undo of a first link, write `noteUnlinked`. `noteLinkDeclined` is no longer written and has the same effect as `noteUnlinked`. | Word decisions and undo |
| Core [**port**](../../glossary.md#port) `core/ports/Lexicon.ts` | `manifest(lang)`, `candidates(lang, cleaned)` and `lexeme(id)` return a versioned `LexiconResult` or an expected `offline` or `unavailable` result. `currentManifest(lang)` reads the last validated manifest in memory. | Lookup and updates |
| Infra `infra/lexicon` | A fetch [**adapter**](../../glossary.md#adapter) keeps the manifest per session and uses network first, falling back to the last one. It fetches files under the version path; on a 404 it refetches the manifest once and retries. If the retry finds a newer manifest, the checker restarts the pass once against that version, using the validated file already in memory. It validates file shape. Tests stub the network behind the same **adapter**. | Lookup and updates |
| Storage | `savedLexemes`, keyed by ID: `{ lexeme, version, inLexicon }`. `lexiconChecks`, keyed by **note** ID: `{ version, cleanedText, candidateIds, candidates }`. Ranked candidates include forms so linking works offline without relying on the HTTP cache. Checks with IDs alone are filled in on the next online pass. This duplicates grammar for repeated words but keeps each check atomic. The cleaned text includes the [**lemma**](../../glossary.md#lemma) and hints so an [**article**](../../glossary.md#article) edit can change the candidate order. Database version 2 adds only these stores. Refresh writes reject older versions. In the same transaction as a check write, the app verifies that the current **note** still has the same cleaned **lemma** and hints. It skips a stale result if another window edited or deleted the **note**. A [**phrase**](../../glossary.md#phrase) can discard a check only while the **note** is still a **phrase**. Link **events** are written in the same transaction as their [**saved lexeme**](../../glossary.md#saved-lexeme). Each refresh write is a separate transaction. A deferred pass keeps its pending counts under a separate per-language key in the settings store, outside the user settings record and [**backups**](../../glossary.md#backup). Completion consumes the counts for that version. | Offline choices and updates |
| [**Service worker**](../../glossary.md#service-worker) | Runtime cache-first for `lexicon/*/<version>/*.json`, network-first for `manifest.json`. **Lexicon** files are never precached: `globIgnores: ['lexicon/**']` in the Workbox options. Old-version entries are removed after a [**lexicon update**](../../glossary.md#lexicon-update). | Lookup and updates |
| **Lexicon** [**module**](../../glossary.md#module) `modules/lexicon` | Draft lookup uses the existing candidate service and discards late responses. Shared inline rows present lexeme choices and hint deletion on Add, Edit and Review grammar. Background checker: runs at start, when the browser reports a connection, on **Check now** and after **note** add, edit or [**import**](../../glossary.md#import--export), checks only stale or unchecked **notes**, links eligible **notes**, and never blocks capture. Also the Review grammar [**sub-page**](../../glossary.md#sub-page) and the Grammar section, which Edit **note** embeds through the **module**'s public API, the [**Library**](../../glossary.md#library) prompt, and the Lexicons list in Settings with one list item per language and a shared check button outside the live region. | Word decisions and updates |
| **Note** **import** | [**Import** planning and saving](../note-importing/implementation.md) use the **lexicon** **port** and the same cleaning and ranking rules as the **Library**. The atomic batch includes **import** **link** **events**, **saved lexemes** and completed checks for all looked-up words, including conflicting single candidates. | Import a file |
| **Backup** and [**restore**](../../glossary.md#restore) | **Backup** format version 2 adds `savedLexemes`. Version 1 is still read. **Restore** adds missing or older **saved lexemes** in the same commit. Purge also clears both new stores. | Backup and restore |

Report unexpected fetch, parse and storage errors through [reportError](../../../src/shared/reportError.ts). `offline`, a stale **link** and conflicts are expected outcomes and are not reported.

For [word selection](behaviour.md#choose-a-word), render **Clear choice** only when the current selection has an entry ID. Candidates alone do not count. Use the draft selection in Add and Edit, including during Study, and the current row selection in Review grammar. A selected removed entry can still be cleared. Hide the action immediately on clearing and preserve the explicit clear decision across lookup replies. In the editor, Save commits that decision and Cancel restores the original selection.

Classify each **note** with one pure function in core, shared by the Library count, Review grammar, the editor, the Study objective, session card and eligibility checks. Derive the outcome from replay, the saved copy and the completed check. Never persist it.

| Latest decision | Automatic linking | Listed in Review grammar |
| --- | --- | --- |
| None | Yes, with exactly one compatible match | With several or conflicting matches |
| `noteLinked` | No | If the entry is missing or removed, no longer matches or contradicts a saved hint |
| `noteUnlinked` or `noteLinkDeclined` | No | With any dictionary match, including a single one |

A later `noteEdited` that changes the target text or hints returns an unlinked **note** to “None”. Derive this from replay order rather than storing the text with the decision. An implied hint that contradicts a link chosen by hand does not list the **note**, because the wording cannot be cleared like a saved hint.

Offline, read validated session data or the versioned files and manifest in Cache Storage. Validate cached responses as for network reads. Never combine versions or rank partial results. Continue past cache misses in background checks and retry on reconnection. A cached manifest cannot establish freshness.

Before Edit note writes a chosen link, take the newest matches for the same cleaned text from the stored check, or from a lookup when the session manifest is newer than the draft. The link write rejects older versions, so without this a background refresh would look like a conflict with another window. Keep the selected ID. If it is absent, stop before writing and hold the draft until the person chooses again or clears the choice. Wait at most two seconds for the lookup, so a stalled connection cannot hold up Save. Keep the draft’s matches when nothing newer can be read.

Reordering keyed rows moves their elements, which drops browser focus. Return focus to the same row after such a move. If the row is gone, focus the nearest remaining choice or control in that note.

Use the completed draft lookup on save. Otherwise the background check triggered by the change handles the **note**.

When a choice contradicts hints, append `noteEdited` without those hints and the link **event** in one transaction after checking the **note** and prior decision. Undo restores the hints and prior decision in the same way, with the decision ordered last. Deleting a hint alone is an ordinary **note** edit followed by matching. Preserve the `literal` marker, which is not a hint.

Write the links found in one background pass as a batch with their **saved lexemes** and checks. Recheck each **note** and decision under the write lock and skip stale ones. A single write replays the whole log, so writing links one at a time would be quadratic. Evaluate notes with a current check but no decision too, so those checked by earlier versions also link. No migration or completion marker is needed. Treat a reported connection only as a prompt to try. An unreachable **lexicon** leaves the notes for the next trigger.

## Import selection and evidence

Keep publication coverage and manual ranking independent of automatic selection. Return an explicit selected **lexeme** ID or a reason alongside the full ranked list. Pass that ID through preview, confirmation and atomic capture. Never commit the first ranked candidate by position. Use the same evidence and version for interpretation and selection. Associate each check with the final output identity, including distinct outputs of one source record.

The **language pack** distinguishes explicit from inferred hints. Resolve [explicit and inferred grammar](../note-importing/behaviour.md#explicit-and-inferred-grammar) before ranking, then use every accepted hint for exclusion. Extract labels such as `(f.)` on **import**, capture and edit through one shared function. The **language pack** supplies [implied hints](behaviour.md#import-counts). Represent *die* and *ein* as alternatives, since neither implies one **gender**. If explicit hints contradict each other, return an error that blocks the **import** or save. Compare each supplied property as supported, contradicted or unknown. Exclude only contradictions for automatic selection. Use recorded forms for number and French adjective verification. For German, preserve mixed reflexive usage and derive separability only from reliable template or conjugation evidence. A separable verb with a joined imperative such as `übersetzt` alongside `setzt über` supports both uses. Joined subordinate forms such as `anfängt` alone do not establish mixed use. Missing tags alone prove neither negative. Keep these properties within the verb paradigm. Literal expressions bypass automatic selection on subsequent checks too. Preserve manual access to alternatives.

## Published files

Use the [manifest and file layout](../publishing-lexicons/implementation.md#published-files-r3) to select the **lemma** file and any additional files for a recorded plural. Read all matches from one version. An incomplete read fails the entire **lookup**.

Both [**lexicon version**](../../glossary.md#lexicon-version) formats, fixed-width UTC timestamps and legacy dates, sort chronologically as strings. A timestamp follows a date with the same day. Remove colons only in directory names. Refresh and cache eviction compare complete versions; **backup** and **restore** preserve both formats. Test the transition with a controlled clock, stale caches and mixed **backups**.

## Cost and limits

- **Device:** a first check of 72 **notes** fetches about 50 files, roughly 200 kB compressed. A full vocabulary of 1,000 **notes** approaches the whole **lexicon**, 2.2 MB compressed, fetched once. A **saved lexeme** is 1–2 kB.
- **Background work:** only at start, on reconnection, after a **note** change or on **Check now**, and only for stale **notes**.

## Documents to update

- [Glossary](../../glossary.md) and [spec index](../README.md) cover the **lexicon** terms and the responsibilities of `core/lexicon`, `infra/lexicon` and `modules/lexicon`.
- [File formats](../../file-formats.md): **backup** version 2.
- Specs for [**note** importing](../note-importing/behaviour.md), [**note** editing](../note-editing/behaviour.md), [app navigation](../app-navigation/behaviour.md) (Review grammar and the Lexicons panel), [**backup**](../backup-data/behaviour.md), [**restore**](../restore-backup/behaviour.md) and [purge](../purge-local-data/behaviour.md).

## Verification

| Scenarios | Tests |
| --- | --- |
| Version changes | Check startup and manual refresh against cached date-only files in the built [**PWA**](../../glossary.md#pwa). Verify that the **service worker** excludes **lexicons** from precaching. Exercise mixed versions and stale **restores** in `tests/saved-lexeme-backup.test.ts`. |
| Cleaning and ranking | `tests/lexicon.test.ts` covers **lookup** cleaning and ranking. Check that plural choices survive reopening. |
| Clear choice | With two matches for *tour*, check the action is absent until *la tour* is selected. Clear it and check immediate removal, including after a late reply. Verify Cancel restores a saved choice and Save keeps it cleared after reopening. Cover Add, Edit in Library and Study, and clearing a removed entry in Review grammar. |
| Updates during a choice | `tests/link-words.test.ts` stores a newer check while Edit note holds a choice. It covers reordered matches, Save, Cancel, a removed choice and a lookup against a newer manifest, including one that never answers. It checks focus on reordered and removed rows in Edit note and Review grammar. |
| Decisions and hints | Test every row of the decision table against a background check, including a later text or hint change and older declined **events**. Check that a contradicted hint and the link commit or fail together in both storage adapters, and that Undo restores both. Cover every implied hint in both languages, on import and in manual entry, including a single candidate that conflicts. |
| Link later | Cover each trigger, a reported connection with an unreachable **lexicon**, a failed pass and a repeated one. Verify one transaction per pass in both storage adapters and the same links as an online **import**. Include notes from earlier versions with and without a completed check, and a restored **backup**. |
| Review grammar | `tests/link-words.test.ts` checks replay, undo and deletion. Component tests for Review grammar and the Grammar section, keyboard only, cover leaving a word for later and clearing a link, focus after each action, failing writes and a second-window conflict. |
| Import | Exercise the [**import** examples](../note-importing/behaviour.md#acceptance-examples). Verify the [import counts](behaviour.md#import-counts), offline **Library** choices, stale replies and rollback of the entire batch. |
| Refresh | `tests/fetch-lexicon.test.ts` and `tests/lexicon-refresh.test.ts` cover file selection and reuse, failed reads, the version 1 database upgrade, removed IDs and partial refreshes. |
| Background checks | `tests/background-lexicon.test.ts` exercises the browser services with fake [**IndexedDB**](../../glossary.md#indexeddb--dexie) and stubbed fetches. It covers a deployment during **lookup**, failure and retry, edits, offline capture, batch **import**, grading and the next online start. |
| Backup and restore | Round-trip a version 2 **backup** and **restore** it onto an empty database offline. Read a version 1 **backup**. |
| Lexicons panel | `tests/lexicons-panel.test.ts` checks offline retry, keyboard focus, repeated presses and the absence of the panel and requests for Spanish. Linking controls are covered separately. |

For [word mapping](../note-importing/behaviour.md#german-and-french-word-mapping), test an eligible second-ranked ID through save and offline replay, all excluded, unknown properties, mixed senses, verified and missing French forms, separately linked noun outputs and literal fallback. Assert manual ranking and publication coverage retain all candidates. Check that only the linked **lexeme** supplies exercise forms.
