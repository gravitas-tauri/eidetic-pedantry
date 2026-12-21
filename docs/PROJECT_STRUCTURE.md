# Project Structure: Language Flashcard PWA

Companion to the [rough spec](Language%20Flashcard%20App%20Rough%20Spec.md). Defines the codebase layout, module boundaries and the initial set of components. Draft v0.1.

## 1. Stack

| Concern | Choice |
|---|---|
| UI framework | Vue 3 (Composition API, `<script setup>`) |
| Language | TypeScript (strict) |
| Build | Vite |
| PWA | `vite-plugin-pwa` (manifest + Workbox service worker) |
| State | Pinia (UI/session state only; not the source of truth for data) |
| Routing | Vue Router (hash or history mode, see PWA notes) |
| Local storage | IndexedDB via Dexie |
| Scheduler | `ts-fsrs` behind our own interface |
| Unit tests | Vitest |
| Component tests | Vitest + `@vue/test-utils` |
| E2E (later) | Playwright |
| Lint / boundaries | ESLint + `eslint-plugin-boundaries` (or `dependency-cruiser`) |
| Hosting | GitHub Pages via GitHub Actions |

## 2. Architecture principles

1. **Layered, with one-way dependencies.**
   `core` (pure logic) <- `infra` (adapters) <- `modules` (features) <- `app` (wiring).
2. **`core` is framework-free.** Plain TypeScript. No Vue, no browser APIs, no Dexie. Fully unit-testable in Node.
3. **Features are modules.** Each module owns its components, composables, store and routes, and exposes a small public API through its `index.ts`.
4. **Modules never import each other's internals.** They talk via public APIs, shared `core` types, or events. Enforced by lint rules.
5. **Infrastructure sits behind interfaces.** Storage, sync, audio and the scheduler are interfaces defined in `core`, with implementations in `infra`. Swapping Dexie, Drive, Dropbox or FSRS means writing a new adapter, not touching features.
6. **Event log is the source of truth.** Reviews and edits are appended as events. Card scheduling state is derived and can be recomputed. This makes sync (merge = union of logs) and bug recovery straightforward.
7. **Static reference data is built by the maintainer.** The lexicon is published as versioned static files, one small file per two-letter lemma start, fetched only when a note needs them. It is separate from user data. See [linking notes to lexemes](specs/linking-notes-to-lexemes/implementation.md).

## 3. Directory layout

```
flashcards/
├─ AGENTS.md                    # Stack decisions + conventions for AI agents
├─ README.md
├─ package.json
├─ vite.config.ts               # Vite + vite-plugin-pwa config, `base` path
├─ tsconfig.json
├─ eslint.config.js             # includes module boundary rules
├─ index.html
├─ .github/
│  └─ workflows/
│     └─ deploy.yml             # build + deploy to GitHub Pages
├─ public/
│  ├─ icons/                    # PWA icons (192, 512, maskable, apple-touch)
│  └─ robots.txt
├─ data-src/                    # Raw lexicon sources (downloaded, not committed or shipped)
│  └─ README.md
├─ scripts/
│  ├─ lexicon-update.ts         # Creates or updates a language's lexicon: npm run lexicon:update -- fr
│  └─ resolve-ts.mjs            # Lets Node run app TypeScript that imports without extensions
├─ tests/
│  └─ e2e/                      # Playwright (later)
└─ src/
   ├─ main.ts
   ├─ App.vue
   │
   ├─ app/                      # Composition root: wiring only, no business logic
   │  ├─ router.ts
   │  ├─ providers.ts           # Builds and provides infra implementations (DI)
   │  ├─ pwa.ts                 # Service worker registration + update prompt
   │  └─ layout/
   │     ├─ AppShell.vue
   │     └─ NavBar.vue
   │
   ├─ core/                     # Pure TypeScript. No Vue, no browser APIs.
   │  ├─ model/                 # Domain types
   │  │  ├─ note.ts
   │  │  ├─ card.ts
   │  │  ├─ deck.ts
   │  │  ├─ language.ts
   │  │  ├─ review.ts
   │  │  └─ index.ts
   │  ├─ events/                # Event types + reducers (log -> state)
   │  │  ├─ events.ts
   │  │  ├─ reduce.ts
   │  │  └─ merge.ts           # Union/dedupe logs from multiple devices
   │  ├─ scheduler/
   │  │  ├─ Scheduler.ts       # Interface
   │  │  └─ fsrs/              # ts-fsrs adapter
   │  ├─ selection/            # "Test selection": what to show next
   │  │  ├─ SelectionPolicy.ts
   │  │  ├─ buildQueue.ts
   │  │  └─ filters.ts
   │  ├─ lexicon/              # Shared lexeme types, IDs, files and candidate ranking
   │  ├─ grammar/              # Language packs (data-driven)
   │  │  ├─ LanguagePack.ts    # Interface
   │  │  ├─ fr/                # French annotations, lookup, Wiktextract mapping and future generators
   │  │  ├─ de/ es/ it/        # Future packs implement the same contract
   │  │  └─ index.ts           # Register each pack here once
   │  ├─ matching/             # Typed-answer comparison (accents, typos, articles)
   │  │  └─ checkAnswer.ts
   │  └─ ports/                # Interfaces implemented by infra
   │     ├─ Storage.ts
   │     ├─ SyncAdapter.ts
   │     ├─ AudioPlayer.ts
   │     └─ Clock.ts           # Injectable time, for deterministic tests
   │
   ├─ infra/                    # Implementations of core ports
   │  ├─ storage/
   │  │  ├─ dexie/             # IndexedDB implementation
   │  │  └─ memory/            # In-memory implementation for tests
   │  ├─ sync/
   │  │  ├─ drive/             # Google Drive appDataFolder adapter
   │  │  ├─ file/              # Manual export/import adapter
   │  │  └─ none/              # No-op adapter (local only)
   │  ├─ audio/
   │  │  └─ webSpeech/         # Browser TTS
   │  ├─ lexicon/              # Fetches lexicon files when a note needs them
   │  └─ importExport/
   │     ├─ csv.ts
   │     ├─ json.ts
   │     └─ anki.ts            # Later
   │
   ├─ modules/                  # Feature modules (UI + feature logic)
   │  ├─ lexicon/               # Link words, Word section, background checks and saved lexeme refreshes
   │  ├─ capture/               # Add / edit notes and cards
   │  ├─ review/                # Study session
   │  ├─ decks/                 # Decks, tags, browsing, search
   │  ├─ drills/                # Grammar drills (gender, conjugation, declension)
   │  ├─ stats/                 # Progress, forecast, weak spots
   │  ├─ sync/                  # Sync status, sign-in, manual export
   │  ├─ settings/              # Per-user preferences
   │  └─ onboarding/            # First-run flow
   │
   └─ shared/                   # Reusable, feature-agnostic code
      ├─ ui/                    # Buttons, dialogs, inputs, cards, toasts
      ├─ composables/           # useOnline, useKeyboardShortcuts, etc.
      ├─ i18n/                  # UI strings (English first)
      └─ utils/
```

### Standard internal layout of a module

```
modules/review/
├─ index.ts              # Public API: routes + anything other modules may use
├─ routes.ts
├─ components/           # Presentational components
│  ├─ ReviewCard.vue
│  ├─ GradeButtons.vue
│  └─ SessionSummary.vue
├─ views/
│  └─ ReviewView.vue     # Route-level component
├─ composables/
│  └─ useReviewSession.ts
├─ store.ts              # Pinia store (session state only)
└─ __tests__/
```

## 4. Dependency rules

| Layer | May import from |
|---|---|
| `core` | `core` only |
| `infra` | `core` |
| `shared` | `core` types only |
| `modules/*` | `core`, `shared`, other modules' public `index.ts` (sparingly) |
| `app` | everything |

Modules reach storage, sync, audio etc. via injected ports (provided in `app/providers.ts`), never by importing `infra` directly. This keeps modules testable with the in-memory implementations.

## 5. Initial components

### 5.1 Core (pure TypeScript)

| Component | Responsibility |
|---|---|
| **model** | Types for `Note`, `Card`, `Deck`, `Language`, `ReviewEvent`. Cards reference notes. Each note references a deck for its target and base languages. Notes hold content and cards hold scheduling. |
| **events** | Append-only event definitions (`NoteAdded`, `NoteEdited`, `CardReviewed`, `DeckChanged`, ...). `reduce` rebuilds state. `merge` unions logs from multiple devices and dedupes by event ID. |
| **scheduler** | `Scheduler` interface: given a card state, a grade and a time, return the next state and due date. FSRS adapter first. Others (SM-2) can be added without touching callers. |
| **selection** | Decides what to test next. See 5.4. |
| **lexicon** | The `Lexeme` type and feature keys, lexeme IDs, lexicon files, matching and candidate ranking. Shared by `scripts/lexicon-update.ts` and the app. |
| **grammar** | One [LanguagePack](../src/core/grammar/LanguagePack.ts) per supported lexicon. Each supplies its grammar fields, annotation parser, lookup rules, recorded plurals and Wiktextract conversion. |
| **matching** | Typed-answer checking: accent-insensitive option, case rules (e.g. German nouns), article handling, typo tolerance returning `correct / close / wrong`. |
| **ports** | Interfaces: `Storage`, `SyncAdapter`, `AudioPlayer`, `Clock`. |

### 5.2 Infrastructure

| Component | Responsibility |
|---|---|
| **storage/dexie** | IndexedDB implementation of `Storage`. Tables: `events`, `notes`, `cards` (derived cache), `decks`, `settings`, `syncState`. |
| **storage/memory** | In-memory `Storage` for unit and component tests. |
| **sync/drive** | Google Drive `appDataFolder` adapter: sign-in, push/pull event log chunks, conflict-free merge via `core/events/merge`. |
| **sync/file** | Manual export/import of a JSON file. The first sync "adapter" to build, and the permanent fallback. |
| **audio/webSpeech** | Browser TTS with per-language voice selection. |
| **lexicon** | Fetches the lexicon file for a word when a note needs it, and keeps saved lexemes current after a lexicon update. |
| **importExport** | CSV and JSON now; Anki later. |

### 5.3 Feature modules

| Module | Responsibility | Phase |
|---|---|---|
| **lexicon** | Shows link suggestions in the Library, handles decisions in Link words and Edit note, checks notes and refreshes saved lexemes on the device. | 1 |
| **capture** | Fast add form (target text, meaning, context, source, tags), edit and delete, optional suggestion hooks later. Emits note and card events. | 0 |
| **review** | The study session: show prompt, reveal or type answer, grade, undo, end-of-session summary. Calls `selection` for the queue and `scheduler` for updates. | 0 |
| **decks** | Create decks, assign tags, browse and search notes, bulk actions, per-deck settings. | 1 |
| **settings** | Active languages, daily limits, enabled card types, typed-answer strictness, theme. Per-user from day one. | 1 |
| **stats** | Retention, maturity breakdown, review forecast, weak spots by tag or grammar category. | 1 |
| **drills** | Gender, conjugation and declension drills: choose a verb or noun set and parameters, generate cards via `core/grammar`. | 2 |
| **sync** | Sync status ("last synced"), Drive sign-in, export/import controls, data safety UI. | 3 |
| **onboarding** | First-run flow: install-to-Home-Screen hint, language choice, optional starter deck, optional Drive sign-in. | 3 |

### 5.4 Test selection (`core/selection`)

Takes the current card states, user settings and a `SelectionPolicy`, and returns an ordered queue.

Responsibilities:

- Pull cards that are due, most overdue first (or by policy).
- Introduce new cards within the session size, optionally spread across decks and languages.
- **Sibling burying:** don't show cards from the same note back to back, or in the same session if configured.
- **Interleaving:** mix card types and categories rather than blocking them, configurable.
- **Catch-up mode:** if the backlog is large after time away, cap the session size and prioritise by risk of forgetting.
- **Filtered sessions:** by deck, tag, language, card type or grammar category (e.g. "German dative only"), and by weak spot (high lapse count).
- Pure function in, queue out; no storage or UI access, which makes it easy to unit test with fixed clocks.

Rough shape:

```ts
interface SelectionPolicy {
  maxNew: number;
  maxReviews: number;
  buryScope: 'none' | 'session' | 'day';
  interleave: boolean;
  filter?: CardFilter;
  catchUp?: { enabled: boolean; sessionCap: number };
}

function buildQueue(
  cards: CardState[],
  policy: SelectionPolicy,
  now: Date,
): QueueItem[];
```

### 5.5 Key interfaces (sketch)

```ts
// core/scheduler/Scheduler.ts
interface Scheduler {
  initialState(now: Date): SchedulingState;
  review(state: SchedulingState, grade: Grade, now: Date): SchedulingState;
  dueAt(state: SchedulingState): Date;
}

// core/ports/Storage.ts
interface Storage {
  appendEvents(events: AppEvent[]): Promise<void>;
  readEvents(since?: EventCursor): Promise<AppEvent[]>;
  getNotes(query?: NoteQuery): Promise<Note[]>;
  getCards(query?: CardQuery): Promise<CardState[]>;
  getSettings(): Promise<Settings>;
  putSettings(s: Settings): Promise<void>;
}

// core/ports/SyncAdapter.ts
interface SyncAdapter {
  readonly id: string;                     // 'drive' | 'file' | 'none'
  isSignedIn(): Promise<boolean>;
  signIn(): Promise<void>;
  pull(since?: SyncCursor): Promise<{ events: AppEvent[]; cursor: SyncCursor }>;
  push(events: AppEvent[]): Promise<SyncCursor>;
}
```

Exact shapes will change as the data model settles; the principle is that features talk to interfaces.

### 5.6 Adding a language pack

1. Implement [LanguagePack](../src/core/grammar/LanguagePack.ts) in `src/core/grammar/<code>/index.ts`. The [French pack](../src/core/grammar/fr/index.ts) shows how the public entry point delegates to local files. Keep language-specific spellings, feature keys and future drill generators inside that directory.
2. Register the pack in [the registry](../src/core/grammar/index.ts). The app can offer a deck language without a lexicon. Add its code to the deck language list only if missing.
3. Build the language’s lexicon with `npm run lexicon:update -- <code>`. Check extraction, matching, sample coverage, backup and app-file round trips. Extend the shared grammar types and lexeme validation for genuinely new features such as grammatical case or neuter gender.

The editor renders the registered fields. Capture, import, editing and background checking use the same rules. [FD-19](https://github.com/gravitas-tauri/eidetic-pedantry/issues/24) can extend the pack interface for generation without moving French rules into shared components.

## 6. PWA specifics

- **`vite-plugin-pwa`** generates the manifest and service worker.
- **Update strategy:** `registerType: 'prompt'`, with an inline "Reload to update" notice, so users don't sit on a stale copy. Implemented in `app/pwa.ts`.
- **Precache** the built app shell. Lexicon files are excluded (`globIgnores`) and cached at runtime when a note needs them, so the initial download stays small.
- **GitHub Pages subpath:** if hosted at `https://<user>.github.io/<repo>/`, set Vite's `base` to `/<repo>/`, and set the manifest's `start_url` and `scope` to match. Using a `<user>.github.io` repo name or a custom domain avoids this.
- **Router mode:** history mode on GitHub Pages needs a 404 fallback trick; hash mode avoids it. Prefer hash mode for v1.
- **Icons:** 192px, 512px, a maskable icon and an Apple touch icon.
- **Verify early:** deploy a near-empty build, install on iPhone, enable airplane mode, confirm it opens.

## 7. Conventions

- **Naming:** `PascalCase.vue` components, `camelCase.ts` modules, `useXxx` for composables, `index.ts` as the only public entry point per module.
- **No business logic in `.vue` files.** Components render and delegate to composables, which delegate to `core`.
- **Time and randomness are injected** (`Clock` port, seedable RNG), so tests are deterministic.
- **Every `core` module has unit tests** before UI is built on top of it.
- **Data versioning:** events and stored records carry a `schemaVersion`; migrations live beside the storage implementation.
- **Lexicon data** is versioned and written by `scripts/lexicon-update.ts` into `public/lexicon/`, never edited by hand.

## 8. Suggested build order (Phase 0)

1. Scaffold: Vite + Vue 3 + TS, ESLint with boundary rules, Vitest.
2. **Done:** Deploy an empty PWA to GitHub Pages and verify the install and offline path on iPhone.
3. `core/model` and `core/events` (types, reducer).
4. `core/scheduler` with the FSRS adapter and tests.
5. `core/selection` (basic due plus new-card queue) with tests.
6. `infra/storage/memory`, then `infra/storage/dexie`.
7. `modules/capture` (add, edit, delete).
8. `modules/review` (session, grading, summary).
9. `infra/importExport` (JSON and CSV) and `infra/sync/file` for backup.
10. Use it daily for a couple of weeks before starting Phase 1.

## 9. Open questions for this structure

1. Pinia stores per module versus plain composables: is Pinia worth it for session-only state?
2. SQLite-WASM instead of Dexie, if queries get complex (weak-spot analytics, search)? The `Storage` port keeps this swappable.
3. Monorepo with a separate `core` package, or keep a single package with lint-enforced boundaries? Single package is simpler to start.
4. How should derived card state be cached versus recomputed from events on startup, as the log grows?
