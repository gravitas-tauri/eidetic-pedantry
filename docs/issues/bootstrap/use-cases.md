# Use cases and foundations: Language Flashcard PWA

Draft v0.2. The single list of work for the app: what people do with it (use cases) and the technical work underneath (foundations), with an MVP flag, a phase and dependencies for each. Terms are defined in `GLOSSARY.md`.

## How to read this

There are two kinds of item:

- **UC-xx, use cases:** something a person does with the app.
- **FD-xx, foundations:** technical work the use cases stand on (data model, scheduler, storage, tooling).

Each item has:

| Field | Meaning |
|---|---|
| **ID** | Stable number. Never reuse or renumber once issues exist. |
| **Title** | A short phrase. |
| **Description** | One or two sentences on the behaviour or the work. |
| **MVP** | `Yes` means it is needed for a first version you can use daily on real phrases. |
| **Phase** | Where it lands in the phased plan below. MVP items are all Phase 0. |
| **Depends on** | Other items that must exist first. |

**Vocabulary**
- **Review:** one card shown, answered and graded.
- **Session:** a sitting that works through a queue of cards, i.e. a run of reviews.

**MVP definition:** on one device, offline, a person can add notes, review the cards that are due with FSRS scheduling, and get their data out and back in.

## Phases

| Phase | Name | Content |
|---|---|---|
| 0 | MVP | Add, edit and delete notes, a simple review screen, FSRS scheduling, local storage, CSV and JSON import/export. |
| 1 | Usable daily driver | Decks and tags, typed answers, extra card types, daily limits, basic stats, audio, polished installable PWA. |
| 2 | Grammar layer | Lexicon data, forms, drills, generated cards, weak-spot analysis. |
| 3 | Sync and a few users | Google Drive sync, first-run onboarding. |
| 4 | Nice-to-haves | Anki import, clipboard and share-sheet capture, suggestions. |

## Foundations

| ID | Title | Description | MVP | Phase | Depends on |
|---|---|---|---|---|---|
| FD-01 | Project scaffold | Vite, Vue 3, TypeScript (strict), ESLint and Vitest in place. Done. | Yes | 0 | none |
| FD-02 | Pull request checks | A CI workflow that runs lint, test and build on pull requests, and branch protection on `main` that requires it, so changes only arrive through reviewed PRs. | Yes | 0 | FD-01 |
| FD-03 | Empty PWA on GitHub Pages | Deploy workflow, Pages source set to GitHub Actions, correct `base` path for a project site, hash-mode routing, and a check that the deployed app installs and opens offline on an iPhone. | Yes | 0 | FD-01 |
| FD-04 | Layer and boundary lint rules | Lint rules that enforce the layering: pure logic imports only pure logic, adapters import only pure logic, features reach adapters only through injected interfaces. | Yes | 0 | FD-01 |
| FD-05 | Injected time and ID sources | A clock and an ID generator passed in from outside, so pure logic never reads the time or generates randomness itself and tests are deterministic. | Yes | 0 | FD-04 |
| FD-06 | Domain model | Types for note, card, deck, language and review. A card carries a `deckId`, and a built-in default deck exists. Records carry a schema version. | Yes | 0 | FD-04 |
| FD-07 | Event log and reducer | Append-only event types (note added, edited, deleted, card added, reviewed, review undone, deck changed), and a pure reducer that rebuilds state from the log: ordered deterministically, duplicates skipped, undone reviews ignored. | Yes | 0 | FD-05, FD-06 |
| FD-08 | Scheduler interface and FSRS adapter | A scheduler interface (initial state, review, due date) with FSRS as the first implementation, so another algorithm can be swapped in. | Yes | 0 | FD-06 |
| FD-09 | Queue selection | Builds the list of cards for a session from card state, the fixed daily caps and the current time: due cards first, then new cards up to the cap. | Yes | 0 | FD-05, FD-06, FD-08 |
| FD-10 | Storage interface and in-memory implementation | The storage interface (append and read events, read notes and cards, settings) and an in-memory version for tests. | Yes | 0 | FD-07 |
| FD-11 | IndexedDB storage | The browser implementation of the storage interface, with data stored locally and migrations keyed on schema version. | Yes | 0 | FD-10 |
| FD-12 | App wiring and shell | The composition root that builds the real implementations and hands them to features, plus the router and basic app shell. | Yes | 0 | FD-04, FD-11 |
| FD-13 | Event log merge | Union two logs and drop duplicates by event ID, giving the same result whichever order they are merged in. | Yes | 0 | FD-07 |
| FD-14 | Backup and CSV file formats | The JSON backup format (versioned) and the CSV/TSV note format, with reading and writing for each. | Yes | 0 | FD-07 |
| FD-15 | Installable PWA polish | Icons, manifest, service worker precache, and a "new version available, reload" prompt so people don't stay on a stale copy. | No | 1 | FD-03 |
| FD-16 | Typed-answer matching | Compare a typed answer to the expected one, with options for accents, capitalisation (such as German nouns), articles and typos, returning correct, close or wrong. | No | 1 | FD-05 |
| FD-17 | Audio interface and browser speech | An audio interface with a browser text-to-speech implementation and per-language voice selection. | No | 1 | FD-05 |
| FD-18 | Lexicon data pipeline | A build step that turns raw lexicon sources into compact versioned JSON per language, loaded lazily the first time a language is needed. | No | 2 | FD-01 |
| FD-19 | Language packs and form generators | Per-language data and rules (genders, cases, tenses, articles, plural and agreement rules) and generators that turn a word plus parameters into forms and drill cards. | No | 2 | FD-18, FD-06 |
| FD-20 | Sync interface and Google Drive adapter | A sync interface and a Drive app-data-folder adapter, including a prototype to check Google sign-in works inside an installed iPhone PWA before the design is fixed. | No | 3 | FD-11, FD-13, FD-14 |

## A. Capture

| ID | Title | Description | MVP | Phase | Depends on |
|---|---|---|---|---|---|
| UC-01 | Add a note | Quick-add a front (target language), back (English) and language, with optional context and source. Creates the note and one recognition card, placed in the built-in default deck. | Yes | 0 | FD-07, FD-11, FD-12 |
| UC-02 | Edit a note | Change any field of an existing note. Its cards keep their scheduling. | Yes | 0 | UC-01 |
| UC-03 | Delete a note | Remove a note and its cards from the app. The event log keeps the history. | Yes | 0 | UC-01 |
| UC-04 | Browse notes | Simple list of all notes, so one can be opened for editing or deleting. | Yes | 0 | UC-01 |
| UC-05 | Import notes from CSV | Bulk-add notes from a CSV or TSV file. | Yes | 0 | UC-01, FD-14 |
| UC-06 | Import from a pasted list | Paste lines of text, preview them, then add as notes. | No | 1 | UC-05 |
| UC-07 | Import from an Anki export | Read an Anki deck export into notes and cards. | No | 4 | UC-05 |
| UC-08 | Capture from clipboard or share sheet | Add a note from copied text or the phone's share sheet. | No | 4 | UC-01 |

## B. Organize

| ID | Title | Description | MVP | Phase | Depends on |
|---|---|---|---|---|---|
| UC-09 | Create, rename and delete decks | Manage decks, each with a language. Until this exists, every card sits in the built-in default deck, which can't be deleted. | No | 1 | FD-06 |
| UC-10 | Assign notes to decks and tags | Choose a deck when adding a note or later, and give the note tags. The deck is stored on each card, so one note's cards can live in different decks. | No | 1 | UC-01, UC-09 |
| UC-11 | Search and filter notes | Find notes by text, deck, tag or language. | No | 1 | UC-04, UC-10 |
| UC-12 | Set per-deck options | Per-deck daily limits and enabled card types. | No | 1 | UC-09 |

## C. Expand a note

| ID | Title | Description | MVP | Phase | Depends on |
|---|---|---|---|---|---|
| UC-13 | Enable card types for a note or deck | Choose card types beyond the default recognition card (production, cloze, and so on). | No | 1 | UC-01 |
| UC-14 | Link a note to a lexicon entry | From the note's detail view, link a single-word note to its lexicon entry (lemma, part of speech, gender). Optional and never automatic: if the front text matches an entry the app offers "link to *avoir*?" and the person confirms, choosing between candidates when the match is ambiguous. One link per note. Phrases like "je m'en fous" are never offered a link. | No | 2 | UC-01, FD-18 |
| UC-15 | View the forms of a linked note | Show the conjugation table, declension or plural forms for the linked word. | No | 2 | UC-14, FD-19 |
| UC-16 | Choose forms and generate cards | Pick forms (e.g. "*avoir*, présent and passé composé") and generate one card per form. Cards go in the note's deck by default, with a "put in deck" choice at generation time (for example a separate drill deck). | No | 2 | UC-15, UC-13, UC-10, FD-19 |
| UC-17 | Regenerate generated cards | Rebuild generated cards after the word or the data changed, keeping scheduling where the card still exists. | No | 2 | UC-16 |
| UC-18 | Correct a wrong form | Fix a form the data got wrong, so the correction applies to every card that uses it. | No | 2 | UC-15 |
| UC-19 | Get suggestions for a note | On request, suggest translation, example sentences or audio. The person accepts or edits each one. | No | 4 | UC-01 |

## D. Study

| ID | Title | Description | MVP | Phase | Depends on |
|---|---|---|---|---|---|
| UC-20 | See what is due | Show how many cards are due today. | Yes | 0 | UC-01, FD-09 |
| UC-21 | Start a session | Begin a session over all due cards, using fixed default caps of 10 new and 100 review cards a day, kept as constants in one place. | Yes | 0 | UC-20, FD-09 |
| UC-22 | Review a card | See the prompt, reveal the answer, then grade Again / Hard / Good / Easy. FSRS schedules the next due date. | Yes | 0 | UC-21, FD-08 |
| UC-23 | Review by typing the answer | Type the answer and get correct / close / wrong with forgiving matching, then grade. | No | 1 | UC-22, FD-16 |
| UC-24 | End a session and see the summary | Finish the queue or stop early, then see a short summary. | Yes | 0 | UC-22 |
| UC-25 | Undo the last grade | Reverse the most recent grade during a session. Recorded as a `ReviewUndone` event that points at the review it cancels, never by deleting the original event. Applies to the latest grade only. | No | 1 | UC-22, FD-07 |
| UC-26 | Edit, suspend or bury a card mid-session | Fix a typo, hide a card for good, or hide it for today, without leaving the session. | No | 1 | UC-22, UC-02 |
| UC-27 | Play audio for a card | Hear the target-language text read aloud. | No | 1 | UC-22, FD-17 |
| UC-28 | Start a filtered session | Limit a session by deck, tag, language, card type, grammar category or weak spot. | No | 1 | UC-21, UC-10 |
| UC-29 | Set daily limits | Adjust the daily caps on new cards and reviews, replacing the fixed defaults from UC-21. | No | 1 | UC-21 |
| UC-30 | Catch up after time away | After a gap, cap the session size and prioritise cards most at risk of being forgotten. | No | 1 | UC-29 |

## E. Progress and data

| ID | Title | Description | MVP | Phase | Depends on |
|---|---|---|---|---|---|
| UC-31 | Export all data | Download everything as a JSON backup (CSV as well for notes). | Yes | 0 | UC-01, FD-14 |
| UC-32 | Import a backup | Restore from a JSON export, merging without duplicates. | Yes | 0 | UC-31, FD-13 |
| UC-33 | View basic stats | Retention rate, cards by maturity (new / learning / mature) and review forecast. | No | 1 | UC-22 |
| UC-34 | View weak spots | Find lemmas, tags or grammar categories with high lapse rates. | No | 2 | UC-33 |
| UC-35 | Change settings | Active languages, typed-answer strictness, enabled card types, theme. | No | 1 | none |
| UC-36 | Sync with Google Drive | Sign in, sync the event log to the app-data folder, and see "last synced". | No | 3 | UC-31, UC-32, FD-20 |
| UC-37 | First-run onboarding | Install-to-Home-Screen hint, language choice, optional starter deck, optional Drive sign-in. | No | 3 | UC-35, FD-15 |

## MVP summary

**In the MVP:** 14 foundations (FD-01 to FD-14) and 11 use cases (UC-01, UC-02, UC-03, UC-04, UC-05, UC-20, UC-21, UC-22, UC-24, UC-31, UC-32).

Suggested order:

1. **Tooling:** FD-01 (done), then FD-02, FD-03 and FD-04 in parallel.
2. **Core basics:** FD-05, FD-06.
3. **Core logic:** FD-07, then FD-08, FD-13 and FD-14 (independent of each other).
4. **Scheduling and storage:** FD-09, FD-10, then FD-11.
5. **Wiring:** FD-12.
6. **Capture:** UC-01, then UC-02, UC-03, UC-04 and UC-05.
7. **Study loop:** UC-20, UC-21, UC-22, UC-24.
8. **Data:** UC-31, UC-32.

Capture, the study loop and the data use cases are independent of each other once their foundations are in place, so they can be built in parallel.

**Status check:** FD-02 and FD-03 may already be partly done. A deploy workflow exists, but the project README still says the app has no PWA installation or offline support, so FD-03's iPhone install and offline check is worth confirming before it is closed.

## Decisions

Resolved from earlier open questions.

1. **Decks in the MVP.** One implicit, built-in default deck and no deck UI. Cards carry a `deckId` pointing at it from the start, so adding real decks in Phase 1 needs no data migration. (UC-01, UC-09, FD-06)
2. **Undo and the event log.** Undo is a compensating `ReviewUndone` event that references the review event it cancels. The reducer skips undone reviews, and scheduling state is recomputed from what remains. The original event is never deleted, so merging logs from another device can't bring the review back. The UI stays in Phase 1, but the event type is part of the Phase 0 event log. (UC-25, FD-07)
3. **Where "expand" starts.** Capture stays a quick form. Expansion is something the person triggers afterwards from the note's detail view, with no prompt after saving. (UC-14 onward)
4. **Notes without forms.** Lexicon linking is optional and never silent: the app may suggest a link for single words and the person confirms. One link per note, and phrases never get one. (UC-14)
5. **Deck for generated cards.** Deck membership lives on the card, set when the card is created. Generated cards default to the note's deck, with a choice at generation time. A separate drill deck also gives a natural place to cap new cards per day. (UC-10, UC-16)
6. **Default limits in the MVP.** Constants of 10 new cards and 100 reviews a day, to be adjusted after a couple of weeks of real use. These are starting guesses. (UC-21, UC-29)

## Turning these into GitHub issues

GitHub numbers issues itself (#1, #2, ...), so the IDs here are not the issue numbers. They are kept in the issue title, so every issue reads like `UC-22: Review a card` or `FD-07: Event log and reducer`. Commits, PRs and this document can then refer to either form.

- One issue per item. The description is the body.
- Labels: `usecase` or `foundation`, `mvp` where MVP is Yes, `phase-0` to `phase-4`, and for use cases an area label (`capture`, `organize`, `expand`, `study`, `data`).
- Create a milestone per phase. The MVP milestone holds the `mvp` issues.
- Create the issues in ID order, record which ID became which `#n`, then add the "Depends on" column as `Blocked by #n` lines in a second pass.
- Afterwards, add an "Issue" column to the tables here that links each ID to its issue.
