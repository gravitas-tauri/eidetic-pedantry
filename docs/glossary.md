# Glossary

Shared terms for [specifications](specs/README.md), issues and screens. Items marked **(open)** are not yet decided and are collected at the end.

Each entry marks its use in the app with _n_ (noun or noun phrase), _v_ (verb or action) or _adj_ (adjective). The labels describe the domain term, independent of the grammar of a word being studied.

## Choosing words for issue titles, specs and screens

Name the object and the action. A title should make sense outside its project area.

| Ambiguous wording | Use instead |
| --- | --- |
| Front / back of a card | **Prompt** before reveal and **answer** on reveal. Use **target text** and **meaning** for note content. |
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

### Answer

_n_ What the learner tries to recall. Several expressions can be valid answers to one prompt.

### Available form

_n_ A grammatical selection for which the language pack can supply a prompt and at least one reliable answer. A supported selection with insufficient evidence is unavailable. This says nothing about whether the form exists in the language. Unsupported selections fall outside the pack’s coverage.

### Base language

_n_ The language the learner knows, used for meanings and production prompts. It differs from the target language.

### Bury

_v_ Hide one card until the next local midnight. Its siblings and schedule are unaffected.

### Card

_n_ One thing to test, created from a note. A card references its note and has a card type. Recognition and production derive their prompts and answers from the note. A grammar card stores a prompt and accepted answers in one direction. A question is what a card asks. Replay derives its scheduling state. One note can have several cards.

### Card type

_n_ The kind of question a card asks. Recognition (target language to base language), Production (base language to target language), Cloze (blank in a sentence), Gender, Plural, Conjugation, Declension, Agreement, Listening.

### Catch-up mode

_n_ After time away, caps the session size and prioritises the cards most at risk of being forgotten, instead of showing the whole backlog.

### Cloze

_n_ A sentence with a blank to fill in, used to practise grammar in context.

### Deck

_n_ A named group of notes with a fixed target and base language. Its optional description can identify a course book. A note’s source can identify a particular page. Study determines which questions to practise.

### Drill

_n_ A fast run of generated cards on one grammar area, such as German dative or *avoir* in the present tense.

### Due date

_n_ The date and time a card is next scheduled to be reviewed. A reviewed card is **due** at that time or once it has passed.

### Eligible card

_n_ An existing card that passes the selection, settings and visibility checks. Its schedule determines when it can enter the queue.

### Existing card

_n_ A card already stored for a note, even if suspended or deselected.

### Filtered session

_n_ A session limited by source decks, note tags, word types or learning objectives.

### Grammar card

_n_ A card for one grammatical selection, such as the first person singular present of *aller*. Its note, card type, linked lexeme and feature key identify it. Two notes linked to the same word have separate cards.

### Grade

_n, v_ The person's own rating of how well they recalled a card: **Again**, **Hard**, **Good** or **Easy**. Not the same as the app's verdict on a typed answer (see **close**).

### Interleaving

_n_ Mixing card types and categories in a session instead of showing them in blocks.

### Lapse

_n_ Forgetting a card that was already learned, recorded when it is graded Again. A high lapse count marks a **weak spot**.

### Learning objective

_n_ What to practise, such as recognition, production or noun gender. One objective can select several independently scheduled cards.

### Learning / mature

_adj_ Maturity stages of a reviewed card. A **learning** card has a current interval under 21 days. A **mature** card has one of 21 days or more.

### Meaning

_n_ The note’s translation or explanation in its deck’s base language.

### Measured review

_n_ A review at least 24 hours after the same card's previous one, counted in retention.

### Missing card

_n_ An eligible question with no stored card, such as a missing production direction or a selected plural. Starting the session creates the card. A new card already exists.

### New card

_n_ A card with no active recorded review, including one whose reviews have all been undone.

### Note

_n_ One thing you want to remember (a word or phrase), in one deck, with target text, meaning, optional grammar, context, source and tags. Notes hold content, cards hold scheduling.

### Note card

_n_ A recognition or production card using the note’s own text and meaning. Each direction has its own schedule. Review decks is a shortcut for these two directions.

### Note form

_n_ Practice using the note’s target text and meaning. Recognition asks for the meaning. Production asks for the target expression. Both work without a lexeme link.

### Note grammar

_n_ Structured grammatical properties of a particular use of a word, such as part of speech, gender and grammatical number. **Explicit grammar** comes from an import column or a label in the target text. It is saved as a hint that can be deleted but not edited. **Implied grammar** comes from wording such as an article and is never saved. Both help match the note to a lexeme. An explicit number hint also guides vocabulary display. **Inherited grammar** comes from the linked lexeme. Note tags categorise notes independently.

### Note tag

_n_ A free label on a note (source, topic, grammar point) used for filtering.

### Overdue

_adj_ Due for some time already. How overdue a card is matters for ordering, especially in catch-up mode.

### Phrase

_n_ Target text treated as a multi-word expression (for example "je m'en fous"). The app skips phrases during lexeme lookup. A reflexive pronoun with a verb can still identify one lexeme.

### Production

_n_ A note-form objective. The meaning is the prompt and the target expression is the answer.

### Prompt

_n_ The expression or cue shown before the learner reveals the answer. A blank marks the missing article in a gender question, for example *___ Zug*.

### Queue

_n_ The ordered list of cards for a session, built by `core/selection`.

### Recognition

_n_ A note-form objective. The target expression is the prompt and the meaning is the answer.

### Retention

_n_ The share of measured reviews graded Hard, Good or Easy. Not the same as **target retention**.

### Reveal

_v_ Show the answer to the current prompt. The learner then grades their recall.

### Review

_n, v_ One card shown, answered and graded. "Doing a review" means answering and grading a single card.

### Review forecast

_n_ The number of reviewed cards due on each coming day.

### Review log

_n_ The record of each review: which card, when and the grade.

### Saved filter

_n_ Reusable study criteria identified by their normalised values. The name is a display label. A saved filter owns no cards or schedules.

### Session

_n_ A sitting that works through a queue of cards, i.e. a run of reviews.

### Session size

_n_ The maximum total number of due and new cards selected for a session.

### Sibling

_n_ Another card made from the same note.

### Spaced-repetition session

_n_ A session started by the learner with a fixed queue selected from due and new cards.

### Suspend

_v_ Hide one card until explicitly resumed. Its siblings, schedule and history are unaffected.

### Target language

_n_ The language a deck teaches. A note’s target text is in this language.

### Target text

_n_ The word or expression recorded on the note in its deck’s target language.

### Weak spot

_n_ A lemma, tag or grammar category with a high lapse rate.

## 2. Scheduling

### Difficulty

_n_ How hard a card is for this person. A per-card value in FSRS.

### FSRS

_n_ Free Spaced Repetition Scheduler. The default scheduling algorithm. It models memory with three values per card (stability, difficulty and retrievability) and uses them to choose the next due date. Used here through the `ts-fsrs` package, behind our own `Scheduler` interface.

### Interval

_n_ The time between one review and the next due date.

### Retrievability

_n_ The estimated chance of recalling a card right now. It falls over time since the last review.

### Scheduler

_n_ The component that, given a card's state, a grade and the current time, returns the new state and due date. It sits behind an interface so algorithms can be swapped.

### Scheduling state

_n_ Everything the scheduler calculates for a card (stability, difficulty, due date, lapses). Derived from the event log and never stored in it.

### SM-2

_n_ An older, simpler scheduling algorithm. A possible alternative behind the same interface.

### Stability

_n_ Roughly how long a memory lasts. In FSRS, the time for the chance of recall to fall to 90%.

### Target retention

_n_ The recall rate the scheduler aims for when picking due dates (for example 90%). Higher means more reviews. The default is open.

## 3. Answer checking

### Active language

_n_ A target language selected for Study.

### Answer matching

_n_ Comparing a typed answer to the expected one, with options for accents, capitalisation (such as German nouns), articles and typos.

### Answer verdict

_n_ The app’s assessment of a typed answer. The learner chooses the review grade.

### Close

_adj_ A verdict for a typed answer that is nearly right, such as a minor typo or a missing accent. Flagged rather than failed. The three verdicts are **correct**, **close** and **wrong**. It's the app's verdict; the grade is still the person's choice **(open)**.

### Enabled card type

_n_ A card type selected for Study.

### Strictness

_n_ A setting for how exact matching must be.

### Typed answer

_n_ Text the learner enters for the app to check before grading the card.

## 4. Language data

### Agreement

_n_ A word taking the form required by another word. French adjectives agree with their nouns in gender and number. German adjective endings also depend on case and the accompanying determiner.

### Article

_n_ The word that marks a noun's gender, number and case (*der/die/das*, *le/la*, *el/la*, *il/la*).

### Auxiliary verb

_n_ The helper verb used to form compound tenses (*être/avoir*, *sein/haben*).

### Conjugation

_n_ How a verb changes by tense, mood, person and number.

### Content hash

_n_ A fingerprint of a language’s generated files and lookup indexes used to recognise an unchanged build.

### Counterpart

_n_ A separate noun lexeme explicitly related by gender, such as *artisan* and *artisane*. Each has its own plural. A noun can have several counterparts.

### Declension

_n_ How nouns, adjectives and articles change by case, number and gender (a German focus), plus Romance plurals.

### Drill card generation

_n_ Producing questions for selected grammatical features of a lexeme, for example each person of one verb in the present tense.

### Feature key

_n_ The code for a combination of features. Read it from left to right, with dots separating the tags. For example, `ind.pres.1.pl` means indicative, present, first person, plural.

[`Lexeme.forms`](../src/core/lexicon/lexeme.ts) maps each recorded key to a list of written forms. The key depends on the language and part of speech.

| Lexeme | Key | Recorded forms |
| --- | --- | --- |
| French noun *travail* | `pl` | `["travaux", "travails"]` |
| French adjective *heureux* | `f.pl` | `["heureuses"]` |
| German noun *Haus* | `acc.sg` | `["Haus"]` |
| German noun *Haus* | `dat.pl` | `["Häusern"]` |
| French verb *avoir* | `ind.pres.1.pl` | `["avons"]` |
| German verb *gehen* | `ind.pret.1.sg` | `["ging"]` |
| German verb *gehen* | `ptcp.past` | `["gegangen"]` |

For German nouns, `pl` is the nominative plural. Other cases include the case tag. A selection can also use a key that has no stored entry. For *gehen*, the selection `ind.perf.1.sg` asks the German pack to build *bin gegangen*.

The separate `Lexeme.tags` list describes the word as a whole. For example, `aux:sein` tells the pack which auxiliary to use with *gegangen*.

### Feature tag

_n_ A short label for one grammatical choice, such as `pl` for plural. Several tags together describe which form is wanted.

| Feature | Common codes |
| --- | --- |
| [Number](#grammatical-number) | `sg` singular, `pl` plural |
| [Gender](#gender) | `m` masculine, `f` feminine, `n` neuter |
| [Case](#grammatical-case) | `nom` nominative, `acc` accusative, `dat` dative, `gen` genitive |
| [Person](#grammatical-person) | `1` first, `2` second, `3` third |
| [Mood and tense](#tense--mood) | `ind` indicative, `pres` present, `pret` German preterite |
| Participle | `ptcp.pres` present participle, `ptcp.past` past participle |

### Gender

_n_ A grammatical property of a noun. The Gender learning objective asks the learner to supply the definite article as part of the singular noun expression, for example *der Zug*. German distinguishes masculine (`m`), feminine (`f`) and neuter (`n`). French uses masculine and feminine, with `mf` for a noun used as both. In the code, `Lexeme.gender` records noun gender. On an adjective, `f.sg` describes the form that agrees with a feminine singular noun.

### Grammatical case

_n_ A grammatical feature determined by a word’s role in a sentence or by a particular verb or preposition. German shows the difference clearly in the masculine singular.

| Case | Example | Role |
| --- | --- | --- |
| Nominative (*Nominativ*, `nom`) | **Der Hund** schläft. | Subject |
| Accusative (*Akkusativ*, `acc`) | Ich sehe **den Hund**. | Direct object |
| Dative (*Dativ*, `dat`) | Ich helfe **dem Hund**. | Object of *helfen*, which requires the dative |
| Genitive (*Genitiv*, `gen`) | Das ist das Halsband **des Hundes**. | Possessor |

### Grammatical number

_n_ Whether a word refers to one (singular, `sg`) or more than one (plural, `pl`). Number also affects words that agree with it, as in *la maison est* and *les maisons sont*.

### Grammatical person

_n_ First (I, we), second (you) or third (he, she, it, they). Singular and plural describe grammatical number.

### Grammatical voice

_n_ How a verb relates its subject to the action. In the active *Die Firma baut das Haus*, the subject is doing the building. In the passive *Das Haus wird gebaut*, the subject is what is being built. Both examples are in the present tense.

### Inflected form

_n_ The way a [lexeme](#lexeme) is written or spoken to express a particular combination of grammatical features. In *nous avons*, the verb is *avoir* and its inflected form is *avons*. The subject *nous* tells you which person and number to use.

| What varies? | Example | What changes? |
| --- | --- | --- |
| Number | *un travail* → *des travaux* | The noun changes from singular to plural. |
| Gender and number | *un garçon heureux* → *une fille heureuse* → *des filles heureuses* | The adjective agrees with the noun. |
| Case | *die Häuser* → *mit den Häusern* | The noun stays plural. German *mit* requires the dative, so *Häuser* becomes *Häusern*. |
| Person | *j’ai* → *tu as* | The verb stays in the present indicative. The subject changes from first to second person singular. |
| Tense | *ich gehe* → *ich ging* | The verb changes from present to preterite. |
| Mood | *il est* → *qu’il soit* | The verb changes from indicative to subjunctive. |

Different combinations can share a spelling. In *das Haus steht* and *ich sehe das Haus*, *Haus* is nominative in the first sentence and accusative in the second. Both use the singular.

Some answers contain several words. For the German perfect, the app combines *bin* with *gegangen*. [Voice](#grammatical-voice) can also require several words, as in the passive *wird gebaut*. The French and German packs do not currently generate passive drills. See the supported selections for [French](specs/generating-inflected-forms/behaviour.md#r4--french-selections) and [German](specs/generating-inflected-forms/behaviour.md#r5--german-selections).

### Inflection

_n_ Changing a word to express grammatical features while keeping the same lexeme. Verb inflection is called [conjugation](#conjugation). Noun, adjective and article inflection is called [declension](#declension).

### Irregular

_adj_ Describes a word that doesn't follow the language's regular rules, so its forms need to be stored explicitly.

### Language pack

_n_ The data and rules for one language: genders, cases, tenses, article tables, and the generators that produce drill cards.

### Lemma

_n_ The dictionary headword a lexeme is listed under. See the table in section 5 for what it is per part of speech.

### Lexeme

_n_ A word as an abstract unit: a lemma plus its part of speech, and gender for nouns (the verb *avoir*, distinct from the inflected form *ai*). It carries no meaning; meanings belong to notes. Its ID, such as `fr:livre:noun:f`, stays the same across lexicon updates.

### Lexeme link

_n_ A note’s connection to one lexeme, chosen by the person or made automatically when exactly one lexeme matches without a grammar conflict. In the context of a note, this is usually called a *link*. Linking and unlinking are events. Clearing a choice prevents automatic linking until the target text or grammar hints change.

### Lexeme lookup

_n_ Finding lexemes by lemma and, for plurals, recorded inflected forms. Lookup ignores case and accents but ranks exact accents first. Each result is a **candidate**. A lookup alone creates no link.

### Lexicon

_n_ The read-only reference data for each language: lemmas, parts of speech, genders and inflected forms. The maintainer publishes it with the app as static files, which are fetched in parts when a note needs them. Separate from the person's notes. Not a dictionary of meanings. See [Linking notes to lexemes](specs/linking-notes-to-lexemes/behaviour.md).

### Lexicon update

_n_ A newer published version of a language’s reference data. Each device checks for it and refreshes saved lexemes separately.

### Lexicon version

_n_ The ordered identifier of a language’s publication. A UTC timestamp identifies each distinct publication. Legacy versions use just the source date.

### Part of speech

_n_ A grammatical category such as noun, verb or adjective. Study calls these word types. Selecting Nouns limits vocabulary practice to identified nouns.

### Reflexive verb

_n_ A verb used with a reflexive pronoun (*se laver*, *sich waschen*). French grammar calls these pronominal verbs; this app says reflexive throughout. A **reflexive-only** verb has no use without the pronoun (*s'évanouir*, *se fier à*).

### Saved lexeme

_n_ A copy of a linked lexeme kept on the device and in backups, so the link works offline and survives a lexicon update.

### Separable verb

_n_ A German verb whose prefix splits off in some constructions (*anrufen*: *ich rufe an*).

### Source date

_n_ The date of the Wiktionary dump used to build a lexicon.

### Tense / mood

_n_ When an action happens (present, imperfect, future) and the attitude of the verb (indicative, subjunctive, imperative, conditional).

## 5. Parts of speech

A lexeme's part of speech decides which features apply, what its lemma is, and which drills make sense. Other parts of speech (adverbs, prepositions, and so on) are plain vocabulary with no forms for now.

| Part of speech | Lemma is | Features that apply | Drill |
|---|---|---|---|
| Noun | singular or plural for plural-only nouns (nominative in German) | gender, number, case (German), plural formation | Gender, Plural, Declension (German accusative, dative and genitive) |
| Verb | infinitive | tense, mood, person, number, auxiliary, reflexive, separable | conjugation |
| Adjective | masculine singular | agreement (gender, number), case endings (German) | declension, agreement |

## 6. Data and architecture

### Adapter

_n_ An implementation of a port, such as the Dexie storage adapter or the Google Drive sync adapter.

### Core / infra / modules / app

_n_ The four layers, with one-way dependencies. `core` is pure TypeScript, `infra` holds adapters, `modules` holds features, `app` wires everything together.

### Derived state

_n_ Anything rebuilt from the event log, such as current notes and card scheduling state. It can always be recomputed.

### Event

_n_ An append-only record that something happened (note added, note edited, card reviewed, deck changed). Events are the source of truth.

### Event log

_n_ The ordered list of all events. Two devices merge by taking the union of their logs, de-duplicated by event ID.

### Head

_n_ A change with no known successor in its history.

### Module

_n_ A self-contained feature (capture, review, decks, ...) that owns its UI and logic and exposes a small public API through `index.ts`.

### Ordering time

_n_ The timestamp used with the entry ID to determine replay order. A card's reviews apply in order of reported time instead.

### Parent

_n_ A direct predecessor whose change an entry incorporates in the same history.

### Port

_n_ An interface defined in `core` that the app needs from the outside world (storage, sync, audio, clock).

### Reducer

_n_ A pure function that turns an event log into state.

### Reported time

_n_ The originating device’s clock reading for a change.

### Schema version

_n_ A number stored with events and records so older data can be migrated.

## 7. Platform and sync

### App layout

_n_ The note file layout written by the app's notes codec, headed `eidetic-notes-v3`. Import also accepts `eidetic-notes-v2` without grammar.

### `appDataFolder`

_n_ A hidden Google Drive folder that only the app can see, used for sync. It needs only the narrow `drive.appdata` scope.

### Backup

_n_ A JSON file containing the complete event log and settings for recovery.

### Duplicate note

_n_ A proposed note whose trimmed, Unicode NFC-normalised target text and meaning match an existing note in the destination deck or another proposed note, case-sensitively.

### File error

_n_ A fault that stops an import and saves nothing.

### Import / export

_n, v_ Moving data in and out of the app as CSV, JSON or (later) Anki files.

### Import preview

_n_ What the person sees after a note file is read and before anything is saved.

### IndexedDB / Dexie

_n_ The browser's built-in database, and the library used to work with it.

### Note file

_n_ A CSV, TSV or semicolon-delimited text file of notes in a simple layout or app layout.

### Offline-first / local-first

_adj_ The device holds the working copy of the data, and the app works without a connection. Sync is optional.

### Precache

_n_ Files saved up front when the app is installed. Here, the app shell. Lexicon files are fetched when a note needs them instead.

### Problem report

_n_ The event, its position and the reason shown when a backup cannot be restored.

### Problem row

_n_ A row with invalid data that blocks the entire import until corrected.

### Purge local data

_v_ Deliberately remove the app's local data on one device; the planned behaviour is described in [Purge local data](specs/purge-local-data/behaviour.md).

### PWA

_n_ Progressive web app. A web app that can be installed to the Home Screen and run offline.

### Repair local data

_v_ Inspect and explicitly correct or remove damaged local event records, retaining the originals as a recovery copy; the proposed alternative is described in [Repair local data](specs/repair-local-data/behaviour.md).

### Restore

_n, v_ Adding a backup's events and settings to the device's data without changing or removing anything already there.

### Restore preview

_n_ What the person sees after a backup is checked and before anything is written.

### Row

_n_ One record of a note file, numbered with the header as row 1; a quoted cell with line breaks remains in one row.

### Service worker

_n_ A script the browser runs in the background that serves cached files, making offline use possible.

### Simple layout

_n_ A note file layout with a header containing `target` and `base` (or languages, eg. `fr`, `de`), and optionally `context` and `source`.

### Sync

_n, v_ Copying the event log between devices through a sync adapter.

### TTS

_n_ Text to speech. The browser reading text aloud, used for audio.

## 8. Interface

### Area

_n_ One of the app's three main parts, Study, Library and Data, each with a tab. See [App navigation](specs/app-navigation/behaviour.md).

### Entry form

_n_ A group of controls for entering or editing data, such as the Add note screen.

### Field

_n_ One input in an entry form, such as the target text.

### Library

_n_ The area that lists the person's notes and where they add, edit and delete them.

### Sub-page

_n_ A page within an area, reached from the area's page, with a back button to it.

## Open points

1. **Close versus grade.** Should the app suggest a grade from the typed-answer verdict (for example, close suggests Hard), or leave grading entirely to the person?
2. **Target retention default.** FSRS commonly defaults to 90%. Confirm, and decide whether it's a user setting.
