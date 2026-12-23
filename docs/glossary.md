# Glossary

Shared terms for [specifications](specs/README.md), issues and screens. Items marked **(open)** are not yet decided and are collected at the end.

## Choosing words for issue titles, specs and screens

Name the object and the action. A title should make sense outside its project area.

| Ambiguous wording | Use instead |
| --- | --- |
| Word type | **Part of speech** for noun, verb or adjective |
| Type | **Card type** for the question asked, **event type** for what happened, **data type** in code |
| Type an answer | **Enter an answer** for the action, **typed answer** for the answer being checked. Use **type** as a verb when the keyboard matters |
| Form | **Inflected form** for grammar, **entry form** for a set of controls, **field** for one input |
| Generate forms | **Generate inflected forms** for words, **generate drill cards** for questions. One question may accept several inflected forms |
| Match | **Lexeme lookup** for finding words, **answer matching** for checking answers, **duplicate detection** for comparing notes |
| Check | **Check notes against the lexicon** for lookup, **check for lexicon updates** for comparing versions |
| Tag | **Note tag** for a learner’s label, **feature tag** for grammar |
| Person, number, case | **Grammatical person**, **grammatical number**, **grammatical case** where a learner, count or letter case could also be meant |
| Update | **Publish a lexicon** for the maintainer, **refresh saved lexemes** on the device, **update the app** for software |

Examples of clearer issue titles

- FD-19 “Generate inflected forms and drill cards using language packs”
- FD-24 “Look up lexemes and refresh saved lexemes on the device”
- UC-15 “View inflected forms of a linked word”
- UC-16 “Choose inflected forms to practise and generate drill cards”
- UC-18 “Correct an inflected form”

## 1. Notes, cards and study

- **Note**: one thing you want to remember (a word or phrase), in one deck, with target text, meaning, optional grammar, context, source and tags. Notes hold content, cards hold scheduling.
- **Card**: one thing to test, created from a note. A card references its note and has a card type. The front and back shown in review are worked out from the note and the card type, not stored with the card. Replay derives its scheduling state. One note can have several cards.
- **Card type**: the kind of question a card asks. Recognition (target language to base language), Production (base language to target language), Cloze (blank in a sentence), Gender/article, Conjugation, Declension, Listening.
- **Phrase**: target text treated as a multi-word expression (for example "je m'en fous"). The app skips phrases during lexeme lookup. A reflexive pronoun with a verb can still identify one lexeme.
- **Deck**: a named group of notes with its own settings, target language and base language.
- **Target language**: the language a deck teaches. A note’s target text is in this language.
- **Base language**: the language the learner knows, used for meanings and production prompts. It differs from the target language.
- **Note tag**: a free label on a note (source, topic, grammar point) used for filtering.
- **Review**: one card shown, answered and graded. "Doing a review" means answering and grading a single card.
- **Session**: a sitting that works through a queue of cards, i.e. a run of reviews.
- **Spaced-repetition session**: a session started by the learner with a fixed queue selected from due and new cards.
- **Session size**: the maximum total number of due and new cards selected for a session.
- **Review log**: the record of each review: which card, when and the grade.
- **Grade**: the person's own rating of how well they recalled a card: **Again**, **Hard**, **Good** or **Easy**. Not the same as the app's verdict on a typed answer (see **close**).
- **Queue**: the ordered list of cards for a session, built by `core/selection`.
- **Due date**: the date and time a card is next scheduled to be reviewed. A reviewed card is **due** at that time or once it has passed.
- **Overdue**: due for some time already. How overdue a card is matters for ordering, especially in catch-up mode.
- **New card**: a card with no active recorded review, including one whose reviews have all been undone.
- **Learning / mature**: maturity stages of a reviewed card. A **learning** card has a current interval under 21 days. A **mature** card has one of 21 days or more.
- **Measured review**: a review at least 24 hours after the same card's previous one, counted in retention.
- **Retention**: the share of measured reviews graded Hard, Good or Easy. Not the same as **target retention**.
- **Review forecast**: the number of reviewed cards due on each coming day.
- **Lapse**: forgetting a card that was already learned, recorded when it is graded Again. A high lapse count marks a **weak spot**.
- **Weak spot**: a lemma, tag or grammar category with a high lapse rate.
- **Catch-up mode**: after time away, caps the session size and prioritises the cards most at risk of being forgotten, instead of showing the whole backlog.
- **Sibling**: another card made from the same note.
- **Bury**: hide a card's siblings, or a card itself, for the rest of the session or day, so related cards don't appear back to back.
- **Suspend**: hide a card until the person turns it back on.
- **Interleaving**: mixing card types and categories in a session instead of showing them in blocks.
- **Filtered session**: a session limited to a deck, tag, language, card type, grammar category or weak spots.
- **Cloze**: a sentence with a blank to fill in, used to practise grammar in context.
- **Drill**: a fast run of generated cards on one grammar area, such as German dative or *avoir* in the present tense.

## 2. Scheduling

- **Scheduler**: the component that, given a card's state, a grade and the current time, returns the new state and due date. It sits behind an interface so algorithms can be swapped.
- **FSRS** (Free Spaced Repetition Scheduler): the default scheduling algorithm. It models memory with three values per card (stability, difficulty and retrievability) and uses them to choose the next due date. Used here through the `ts-fsrs` package, behind our own `Scheduler` interface.
- **SM-2**: an older, simpler scheduling algorithm. A possible alternative behind the same interface.
- **Stability**: roughly how long a memory lasts. In FSRS, the time for the chance of recall to fall to 90%.
- **Difficulty**: how hard a card is for this person. A per-card value in FSRS.
- **Retrievability**: the estimated chance of recalling a card right now. It falls over time since the last review.
- **Target retention**: the recall rate the scheduler aims for when picking due dates (for example 90%). Higher means more reviews. The default is open.
- **Interval**: the time between one review and the next due date.
- **Scheduling state**: everything the scheduler calculates for a card (stability, difficulty, due date, lapses). Derived from the event log and never stored in it.

## 3. Answer checking

- **Typed answer**: text the learner enters for the app to check before grading the card.
- **Answer matching**: comparing a typed answer to the expected one, with options for accents, capitalisation (such as German nouns), articles and typos.
- **Active language**: a target language selected for Study.
- **Enabled card type**: a card type selected for Study.
- **Strictness**: a setting for how exact matching must be.
- **Answer verdict**: the app’s assessment of a typed answer. The learner chooses the review grade.
- **Close**: a verdict for a typed answer that is nearly right, such as a minor typo or a missing accent. Flagged rather than failed. The three verdicts are **correct**, **close** and **wrong**. It's the app's verdict; the grade is still the person's choice **(open)**.

## 4. Language data

- **Lexicon**: the read-only reference data for each language: lemmas, parts of speech, genders and inflected forms. The maintainer publishes it with the app as static files, which are fetched in parts when a note needs them. Separate from the person's notes. Not a dictionary of meanings. See [Linking notes to lexemes](specs/linking-notes-to-lexemes/behaviour.md).
- **Lexeme**: a word as an abstract unit: a lemma plus its part of speech, and gender for nouns (the verb *avoir*, distinct from the inflected form *ai*). It carries no meaning; meanings belong to notes. Its ID, such as `fr:livre:noun:f`, stays the same across lexicon updates.
- **Lexeme lookup**: finding lexemes by lemma and, for plurals, recorded inflected forms. Lookup ignores case and accents but ranks exact accents first. Each result is a **candidate**. A lookup alone creates no link.
- **Part of speech**: a grammatical category such as noun, verb or adjective.
- **Source date**: the date of the Wiktionary dump used to build a lexicon.
- **Lexicon version**: the ordered identifier of a language’s publication. A UTC timestamp identifies each distinct publication. Legacy versions use just the source date.
- **Content hash**: a fingerprint of a language’s generated files and lookup indexes used to recognise an unchanged build.
- **Lexicon update**: a newer published version of a language’s reference data. Each device checks for it and refreshes saved lexemes separately.
- **Lexeme link** (link in the context of a note): a note's connection to one lexeme, chosen by the person or by opt-in import. Linked, unlinked and declined are events.
- **Saved lexeme**: a copy of a linked lexeme kept on the device and in backups, so the link works offline and survives a lexicon update.
- **Lemma**: the dictionary headword a lexeme is listed under. See the table in section 5 for what it is per part of speech.
- **Inflected form**: one concrete shape of a lexeme, such as *ai* or *avons* for *avoir*.
- **Inflection**: the changes a word undergoes for tense, person, number, gender or case.
- **Feature tag**: a label on an inflected form saying which grammatical feature it carries (tense, person, case, number).
- **Language pack**: the data and rules for one language: genders, cases, tenses, article tables, and the generators that produce drill cards.
- **Drill card generation**: producing questions for selected grammatical features of a lexeme, for example each person of one verb in the present tense.
- **Gender**: the grammatical gender of a noun (masculine, feminine, neuter, depending on language).
- **Article**: the word that marks a noun's gender, number and case (*der/die/das*, *le/la*, *el/la*, *il/la*).
- **Grammatical number**: singular or plural.
- **Grammatical case**: a feature marking the role of a word in a sentence. German has nominative, accusative, dative and genitive.
- **Declension**: how nouns, adjectives and articles change by case, number and gender (a German focus), plus Romance plurals.
- **Conjugation**: how a verb changes by tense, mood, person and number.
- **Tense / mood**: when an action happens (present, imperfect, future) and the attitude of the verb (indicative, subjunctive, imperative, conditional).
- **Grammatical person**: first (I, we), second (you) or third (he, she, it, they). Singular and plural describe grammatical number.
- **Agreement**: adjectives matching the gender and number of the noun they describe.
- **Irregular**: a word that doesn't follow the language's regular rules, so its forms need to be stored explicitly.
- **Reflexive verb**: a verb used with a reflexive pronoun (*se laver*, *sich waschen*). French grammar calls these pronominal verbs; this app says reflexive throughout. A **reflexive-only** verb has no use without the pronoun (*s'évanouir*, *se fier à*).
- **Separable verb**: a German verb whose prefix splits off in some constructions (*anrufen*: *ich rufe an*).
- **Auxiliary verb**: the helper verb used to form compound tenses (*être/avoir*, *sein/haben*).

## 5. Parts of speech

A lexeme's part of speech decides which features apply, what its lemma is, and which drills make sense. Other parts of speech (adverbs, prepositions, and so on) are plain vocabulary with no forms for now.

| Part of speech | Lemma is | Features that apply | Drill |
|---|---|---|---|
| Noun | singular (German: nominative singular) | gender, number, case (German), plural formation | gender/article, declension |
| Verb | infinitive | tense, mood, person, number, auxiliary, reflexive, separable | conjugation |
| Adjective | masculine singular | agreement (gender, number), case endings (German) | declension, agreement |

## 6. Data and architecture

- **Event**: an append-only record that something happened (note added, note edited, card reviewed, deck changed). Events are the source of truth.
- **Reported time**: the originating device’s clock reading for a change.
- **Ordering time**: the timestamp used with the entry ID to determine replay order. A card's reviews apply in order of reported time instead.
- **Parent**: a direct predecessor whose change an entry incorporates in the same history.
- **Head**: a change with no known successor in its history.
- **Event log**: the ordered list of all events. Two devices merge by taking the union of their logs, de-duplicated by event ID.
- **Derived state**: anything rebuilt from the event log, such as current notes and card scheduling state. It can always be recomputed.
- **Reducer**: a pure function that turns an event log into state.
- **Schema version**: a number stored with events and records so older data can be migrated.
- **Port**: an interface defined in `core` that the app needs from the outside world (storage, sync, audio, clock).
- **Adapter**: an implementation of a port, such as the Dexie storage adapter or the Google Drive sync adapter.
- **Module**: a self-contained feature (capture, review, decks, ...) that owns its UI and logic and exposes a small public API through `index.ts`.
- **Core / infra / modules / app**: the four layers, with one-way dependencies. `core` is pure TypeScript, `infra` holds adapters, `modules` holds features, `app` wires everything together.

## 7. Platform and sync

- **PWA** (progressive web app): a web app that can be installed to the Home Screen and run offline.
- **Service worker**: a script the browser runs in the background that serves cached files, making offline use possible.
- **Precache**: files saved up front when the app is installed. Here, the app shell. Lexicon files are fetched when a note needs them instead.
- **Offline-first / local-first**: the device holds the working copy of the data, and the app works without a connection. Sync is optional.
- **IndexedDB / Dexie**: the browser's built-in database, and the library used to work with it.
- **Sync**: copying the event log between devices through a sync adapter.
- **`appDataFolder`**: a hidden Google Drive folder that only the app can see, used for sync. It needs only the narrow `drive.appdata` scope.
- **TTS** (text to speech): the browser reading text aloud, used for audio.
- **Backup**: a JSON file containing the complete event log and settings for recovery.
- **Restore**: adding a backup's events and settings to the device's data without changing or removing anything already there.
- **Purge local data**: deliberately remove the app's local data on one device; the planned behaviour is described in [Purge local data](specs/purge-local-data/behaviour.md).
- **Repair local data**: inspect and explicitly correct or remove damaged local event records, retaining the originals as a recovery copy; the proposed alternative is described in [Repair local data](specs/repair-local-data/behaviour.md).
- **Restore preview**: what the person sees after a backup is checked and before anything is written.
- **Problem report**: the event, its position and the reason shown when a backup cannot be restored.
- **Import / export**: moving data in and out of the app as CSV, JSON or (later) Anki files.
- **Note file**: a CSV, TSV or semicolon-delimited text file of notes in a simple layout or app layout.
- **Simple layout**: a note file layout with a header containing `target` and `base` (or languages, eg. `fr`, `de`), and optionally `context` and `source`.
- **App layout**: the note file layout written by the app's notes codec, headed `eidetic-notes-v3`. Import also accepts `eidetic-notes-v2` without grammar.
- **File error**: a fault that stops an import and saves nothing.
- **Row**: one record of a note file, numbered with the header as row 1; a quoted cell with line breaks remains in one row.
- **Problem row**: a row that cannot be imported and is skipped after confirmation.
- **Duplicate note**: an import row whose trimmed, Unicode NFC-normalised target text and meaning match an existing note or an earlier row that will be imported, case-sensitively.
- **Import preview**: what the person sees after a note file is read and before anything is saved.

## 8. Interface

- **Entry form**: a group of controls for entering or editing data, such as the Add note screen.
- **Field**: one input in an entry form, such as the target text.
- **Area**: one of the app's three main parts, Study, Library and Data, each with a tab. See [App navigation](specs/app-navigation/behaviour.md).
- **Library**: the area that lists the person's notes and where they add, edit and delete them.
- **Sub-page**: a page within an area, reached from the area's page, with a back button to it.

## Open points

1. **Close versus grade.** Should the app suggest a grade from the typed-answer verdict (for example, close suggests Hard), or leave grading entirely to the person?
2. **Target retention default.** FSRS commonly defaults to 90%. Confirm, and decide whether it's a user setting.
