# Language Flashcard App: Rough Spec

*Draft v0.1. A starting point to argue with and refine.*

## 1. Vision

A calm, self-seeded spaced-repetition app for learning one of English, French, German, Spanish and Italian through another. Think Anki's brain with a friendlier, language-aware face, and none of Duolingo's streak guilt, upsells, hearts or popups. The core loop is: **capture** a phrase you met in the wild, **review** it at scheduled intervals, **remember** it long-term.

### Principles

- **No interruptions.** No ads, no nag modals, no gamified guilt. Notifications are opt-in and quiet.
- **Your content first.** Most cards are user-created. Built-in content is a helpful extra, not the product.
- **Language-aware, not just generic flashcards.** The app understands gender, conjugation and declension, so it can drill them and generate variants.
- **Capture must be fast.** If adding a phrase takes more than about 10 seconds, it won't get used.
- **Your data is yours.** Full import/export, offline-capable.

### Non-goals (for now)

- Full structured course with lessons and levels
- Social features, leaderboards, chat tutors
- Speech-recognition scoring (maybe later)
- Languages beyond the four Romance/Germanic ones above (but design so adding one is data work, not a rewrite)

## 2. Users and use cases

Primary user: a self-directed adult learner who reads, watches and travels in the target language and wants to retain what they encounter.

1. *"I just saw 'je m'en fous' in a show."* → Add it in seconds, with a note about where it came from.
2. *"I want to nail German der/die/das."* → Drill nouns with gender, with weak items surfaced more often.
3. *"Conjugating Spanish subjunctive is killing me."* → Generate and drill tense/person variants for chosen verbs.
4. *"I have 10 minutes on the train."* → Open the app, do today's due cards, close it. Done.

## 3. Core features

### 3.1 Card capture

- Quick-add: target text, meaning in the base language, optional context and source.
- Auto-assist (optional, user-triggered): suggest translation, detect part of speech, lemma, gender, example sentences, audio.
- Add from clipboard, share sheet (mobile), or browser extension (later).
- Bulk import: CSV/TSV, Anki deck export, paste-a-list.
- Tags and decks (e.g. language, source, topic).

### 3.2 Card types

| Type | Prompt → Answer | Notes |
| --- | --- | --- |
| Recognition | Target → Base | Default for phrases |
| Production | Base → Target | Typed or self-graded |
| Cloze | Sentence with a blank | Great for grammar in context |
| Gender/article | Noun → article (der/die/das, le/la, el/la, il/la) | Fast-fire drill |
| Conjugation | Verb + tense + person → form | Generated from verb data |
| Declension | Noun/adjective + case (+ number, gender) → form | German focus, plus Romance plurals and agreement |
| Listening | Audio → text/meaning | Uses TTS or user audio |

One "note" (a word or phrase) can spawn multiple cards, and the user chooses which types to enable per note or per deck.

### 3.3 Spaced repetition scheduler

- Use **FSRS** (modern, open-source, more accurate than SM-2) as the default; keep the scheduler behind an interface so SM-2 or others can be swapped in.
- Four-button grading: Again / Hard / Good / Easy.
- Per-card state: stability, difficulty, due date, lapses, review log.
- Daily limits for new cards and reviews, adjustable, with a gentle "catch-up" mode if you've been away (don't dump 400 reviews on someone returning).
- Sibling burying: don't show the recognition and production cards of the same note back to back.
- Optional per-user parameter optimisation from the review log.

### 3.4 Study session

- Single clean screen: prompt, reveal, grade. Keyboard shortcuts on desktop, swipe/tap on mobile.
- Typed-answer mode with forgiving matching (accents optional, minor typos flagged not failed).
- Audio autoplay toggle.
- Undo last grade.
- Session ends cleanly with a short summary. No confetti, no "don't leave!" screens.

### 3.5 Language-aware grammar layer

This is the differentiator. For each language we need structured data, not just free text.

**Lexicon data model (per word):** lemma, part of speech, gender (where relevant), plural forms, irregularities, tags (e.g. separable verb, reflexive, auxiliary être/avoir/sein/haben).

**Verbs:** conjugation tables across tenses and moods (present, preterite/passé composé, imperfect, future, conditional, subjunctive, imperative, etc.) for each language.

**Nouns/adjectives:** gender, plural formation, German cases (nom/acc/dat/gen) and adjective endings, adjective agreement in Romance languages.

**Approach options:**

1. Rule engines per language for regular forms, plus exception tables. This is accurate and offline, but takes real work per language.
2. Import from open data (e.g. Wiktionary-derived datasets such as Wiktextract/Kaikki, plus open conjugation libraries). Fast start, needs quality checks.
3. LLM-generated forms with validation against (1) or (2). Flexible, but must never be the sole source of truth for drills.

Suggested: **2 as the base, 1 for verification of regulars, 3 only for suggestions the user can accept or edit.**

**Variant generation:** from a verb or noun, the user picks "drill me on *avoir* in présent + passé composé" and the app generates the card set. Cards can be regenerated or edited if the data is wrong.

### 3.6 Progress and stats (low-key)

- Retention rate, cards by maturity (new / learning / mature), review forecast.
- Weak-spot view: lemmas, grammar categories or tenses with high lapse rates.
- Optional streak display, off by default, never punitive.

### 3.7 Sync and offline

- Offline-first: reviews and capture work with no connection; the device holds the working copy.
- Optional sync to the user's own Google Drive (hidden app-data folder), so nobody else's server holds anyone's cards. See 5.1.
- Full export (JSON/CSV/Anki-compatible) at any time, plus a visible "last synced" indicator.

## 4. Data model (sketch)

- **User**: settings, scheduler params, daily limits.
- **Language**: code, name, grammar config (genders, cases, tense list).
- **Deck**: name, target language, base language, settings.
- **Note**: fields (target text, meaning, deck reference, context, source, lemma ref, tags).
- **Card**: note ref, card type, variant params (e.g. tense, person), scheduling state.
- **ReviewLog**: card, timestamp, grade, elapsed time, state before/after.
- **Lexeme / Form** (shared, read-only reference data): lemma, POS, gender, inflected forms with feature tags (tense, person, case, number).

Key idea: **notes hold content, cards hold scheduling.** Grammar-generated cards reference lexicon forms rather than copying text, so corrections propagate.

The **review log is append-only and is the source of truth.** Card scheduling state can be recomputed from it, so merging two devices is just taking the union of their logs.

## 5. Platform and tech options

| Option | Fit for this project | Verdict |
| --- | --- | --- |
| PWA (installable web app) | Free, no Mac needed, instant updates. On iPhone, stored data can be evicted after 7 days unless installed to the Home Screen; no background processing; web push only for installed PWAs | **Chosen for v1** |
| Web app in a native wrapper (e.g. Capacitor) | Same code, sturdier storage and notifications. Needs a Mac with Xcode and the $99/year Apple Developer membership for TestFlight or the App Store | Fallback if iOS limits bite |
| React Native / Flutter | Native UI, one codebase for iOS and Android. Same Mac and fee requirements, more work | Not needed |
| Swift / SwiftUI | Best iOS integration (widgets, share extension, CloudKit), but iPhone-only and a separate rewrite | Not needed |

**Decision:** build a local-first PWA, hosted as static files on a free host (GitHub Pages, Cloudflare Pages or Netlify). Store data in IndexedDB (e.g. via Dexie) or SQLite-WASM, keep the scheduler as a pure, well-tested library (the `ts-fsrs` package exists for FSRS), and use browser TTS for audio at first.

### 5.1 Sync and privacy

- Each person syncs to their own Google Drive, using the hidden `appDataFolder` and the narrow `drive.appdata` scope. The app can only see its own files, and the developer holds no user data.
- Sync is an adapter behind a small interface, so Dropbox, WebDAV or plain file export/import can be added later.
- Drive is a file store, not a database: sync an append-only event log (card added, card edited, review done) or periodic snapshots, not row-by-row updates.
- Shared reference data (lexicon, conjugation tables) ships with the app as static assets and never goes through Drive.
- Drive also protects against iOS storage eviction: if Safari wipes local data, the app re-syncs from Drive.
- Sign-in risks to test early: Google access tokens last about an hour, and OAuth popups or redirects can behave badly inside an installed iOS PWA. Check Google's current consent-screen rules too, since apps left in "testing" mode have had short-lived refresh tokens.

### 5.2 Audience

- Target audience is the author plus a couple of others, so no monetisation, accounts database or App Store presence is planned.
- Settings (active languages, daily limits, enabled card types) are per-user from day one.
- First run needs a clear path: install to Home Screen, sign in to Google (optional), optionally import a starter deck.
- Deck sharing is by file or link import, not live shared editing, which would need a real backend.

## 6. Phased plan

**Phase 0: Prototype (a weekend or two)**

- Add/edit/delete phrase cards, simple review screen, FSRS scheduler, local storage, CSV import/export.

**Phase 1: Usable daily driver**

- Decks and tags, typed-answer mode, cloze, daily limits, stats basics, TTS audio, installable PWA.

**Phase 2: Grammar layer**

- Lexicon import for one language (suggest German or French first), gender drill, conjugation drill, declension drill, then expand to the rest.

**Phase 3: Sync and a few users**

- Google Drive sync adapter once the data model has settled, "last synced" indicator, one-tap export, onboarding flow, deck sharing by file or link. Hand it to friends only after sync is solid.

**Phase 4: Nice-to-haves**

- Browser extension or share-sheet capture, Anki import, weak-spot analysis, optional AI assist for suggestions, reading mode (paste a text, tap words to add), pronunciation practice, native wrapper if the PWA's iOS limits become a problem.

## 7. Risks and open questions

1. **Grammar data quality.** Wrong conjugations destroy trust. How much do we verify versus allow user correction?
2. **Scope creep.** The grammar layer for four languages is a big job. Do we start with one language, one grammar area?
3. **Generated variants and scheduling.** If one verb makes 60 conjugation cards, do they each schedule independently? Probably yes, but with sensible caps on how many new ones per day.
4. **Typed answers.** How strict on accents, capitalisation (German nouns), articles?
5. **AI assist.** Worth including for translation/example suggestions? Cost, privacy and accuracy tradeoffs. Keep optional.
6. **Audio.** Browser TTS quality varies by language and device. Is that acceptable at first?
7. **iOS storage and sign-in.** Will data survive in an installed iOS PWA, and does Google sign-in work reliably there? Prototype early.
8. **Existing alternatives.** Anki (powerful but dated and clunky), Memrise, Clozemaster, Lingq. Worth a quick look at where they fall short for you specifically.

## 8. Immediate next steps

1. Build the Phase 0 local-only PWA and use it on real phrases for a couple of weeks.
2. Pick the first language and grammar focus for the grammar layer.
3. Evaluate candidate open lexicon datasets for that language.
4. Prototype Google sign-in and an app-data-folder write inside an installed iOS PWA, before committing to the sync design.
5. Check Google's current OAuth consent-screen rules for a published app that uses only the app-data scope.
