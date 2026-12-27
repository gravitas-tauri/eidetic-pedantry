# Specifications

Start with the person's task. Each behaviour spec describes a journey and its exceptions or the rules that determine an outcome. The implementation link explains the design. Check the status before assuming the app supports the behaviour. Code paths are relative to [src](../../src). See the [glossary](../glossary.md), [layer rules](../development/layer-boundaries.md) and [spec guide](AGENTS.md).

## Which source to use

- Use `current` specs for implemented behaviour and design. A `planned` spec describes intended work and may differ from the code.
- Use issues for motivation. Follow the [planning workflow](../development/README.md#planning-a-change) to establish current needs. The specs govern design, implementation and acceptance.
- Use the [glossary](../glossary.md) for terminology and the [development guides](../development/README.md) for engineering practice. Archived drafts and issue files provide historical context only.

## App and preferences

| Behaviour | Responsibility | Implementation |
| --- | --- | --- |
| [Demo data](demo-data/behaviour.md) | Demonstrate a resettable synthetic library without changing learner data. | [Development bootstrap](demo-data/implementation.md) |
| [App navigation](app-navigation/behaviour.md) | Move between pages, show headings and return to the right place. | [App.vue, app/router.ts, app/pageHeader.ts](app-navigation/implementation.md) |
| [iPhone and iPad screen overviews](screen-overview/behaviour.md) | Review iPhone and iPad layouts using isolated sample data. | [Screenshot generator](screen-overview/implementation.md) |
| [Prototype PWA](prototype-pwa/behaviour.md) | Install, launch offline and reload for an update. | [app/pwa.ts and Vite configuration](prototype-pwa/implementation.md) |
| [Changing settings](changing-settings/behaviour.md) | Edit preferences, validate values and apply the theme. | [app/SettingsPage.vue, core/preferences](changing-settings/implementation.md) |

## Library

| Behaviour | Responsibility | Implementation |
| --- | --- | --- |
| [Managing decks](managing-decks/behaviour.md) | Create, rename and delete decks. | [modules/decks](managing-decks/implementation.md) |
| [Choosing deck languages](choosing-deck-languages/behaviour.md) | Assign a target and base language to a deck and interpret its notes. | [core/model, modules/decks](choosing-deck-languages/implementation.md) |
| [Note editing](note-editing/behaviour.md) | Capture, browse, edit and delete notes and manage their cards. | [modules/capture, note-list and note-edit](note-editing/implementation.md) |
| [Note importing](note-importing/behaviour.md) | Preview a file, resolve duplicates and add notes to a deck. | [modules/note-import, infra/importExport/noteFile.ts](note-importing/implementation.md) |
| [Publishing lexicons](publishing-lexicons/behaviour.md) | Extract and index lexemes, compare publications and report coverage. | [../scripts, core/grammar, core/lexicon](publishing-lexicons/implementation.md) |
| [Linking notes to lexemes](linking-notes-to-lexemes/behaviour.md) | Look up words, choose links and refresh saved lexemes. Includes planned work. | [modules/lexicon, core/grammar, core/lexicon, infra/lexicon](linking-notes-to-lexemes/implementation.md) |
| [Practising inflected forms](choosing-inflected-forms/behaviour.md) | Generate and reuse grammar cards in Study. | [modules/study, core/selection](choosing-inflected-forms/implementation.md) |
| [Viewing inflected forms](viewing-inflected-forms/behaviour.md) | Inspect supported forms of a linked word. | [modules/lexicon, core/grammar](viewing-inflected-forms/implementation.md) |

## Study

| Behaviour | Responsibility | Implementation |
| --- | --- | --- |
| [Study session](study-session/behaviour.md) | Choose a queue, reveal answers, grade and finish. The session plan is marked planned. | [app/StudyPage.vue, modules/study, core/selection](study-session/implementation.md) |
| [Scheduling](scheduling/behaviour.md) | Derive each card's next due date from its review history. | [core/scheduler, infra/scheduler, core/events](scheduling/implementation.md) |
| [Viewing stats](viewing-stats/behaviour.md) | See retention, card maturity and upcoming reviews. | [modules/stats, core/stats](viewing-stats/implementation.md) |

## Data

| Behaviour | Responsibility | Implementation |
| --- | --- | --- |
| [Local storage](local-storage/behaviour.md) | Open the device's data and save changes atomically. | [core/storage, infra/storage, app/providers.ts](local-storage/implementation.md) |
| [Event log](event-log/behaviour.md) | See which actions survive edits, deletion, undo and restore. | [Event catalogue, stored fields and replay](event-log/implementation.md#event-catalogue) |
| [File formats](file-formats/behaviour.md) | Distinguish a JSON backup from a CSV or TSV note file and validate its structure. | [infra/importExport/json.ts and csv.ts](file-formats/implementation.md) |
| [Back up data](backup-data/behaviour.md) | Prepare and save a JSON copy. | [modules/backup, infra/platform/fileSink.ts](backup-data/implementation.md) |
| [Restore a backup](restore-backup/behaviour.md) | Check replay, preview the merge and commit it atomically. | [modules/restore, core/restore](restore-backup/implementation.md) |
| [Purge local data](purge-local-data/behaviour.md) | Confirm permanent removal of this device's database. | [App.vue, infra/storage/indexeddb.ts](purge-local-data/implementation.md) |
| [Repair local data](repair-local-data/behaviour.md) | Planned alternative to purge that would preserve recoverable data. | [Proposed recovery design](repair-local-data/implementation.md) · No dedicated module |

## Where responsibilities overlap

- **Session selection and scheduling.** Use scheduling for replay and due dates. Use study session for queue order and limits. Both describe counts and grading. Check both when changing `gradeCard` in [study](../../src/modules/study/index.ts). The review time rule also affects how restored reviews combine.
- **Decks and notes.** Deck management and language choice share one module. Language choice defines which pair a note inherits. Import and editing both consume that rule. The note spec spans three modules, so a change to browsing alone belongs in its list journey.
- [Generate inflected forms and drill questions](generating-inflected-forms/behaviour.md) using [language packs](generating-inflected-forms/implementation.md).
- **Grammar and lookup.** Capture, editing and import share language packs. Keep parsing and matching rules with lexeme linking and describe each screen's response in its own spec. Publishing lexicons owns source extraction, indexing and version allocation. Linking owns device refresh and the learner’s choices.
- **File validation and recovery.** File formats owns structural checks. Import owns row and duplicate decisions. Restore owns event references and replay. Backup and restore must agree on versions, including saved lexemes.
- **Local data and the app shell.** Startup, theme loading, storage errors and purge share [App.vue](../../src/App.vue). Storage owns transaction guarantees. Purge owns confirmation and deletion. Repair is a separate proposal for the same failure path.

## Coverage of the original drafts

The [rough draft](../archive/Language%20Flashcard%20App%20Rough%20Spec.md) records product ideas. The [development guides](../development/README.md) cover engineering practice. Use the specs above for behaviour and the [issue tracker](https://github.com/gravitas-tauri/eidetic-pedantry/issues) for outstanding work.

- **Phase 0.** The library, study and data specs cover the core loop. The CSV writer exists, but the backup journey only covers JSON and the app has no call to `writeNotes`. A user-facing notes export journey is missing.
- **Later work.** Examples include typed answers, generating drill cards, audio, weak spots, Drive sync and onboarding.
- **Unconfirmed ideas.** No clear commitment found for the ten-second capture target, personalised FSRS tuning, configurable interleaving, swipe controls, quiet notifications, optional streaks, Anki export, link sharing, browser extension, reading mode, pronunciation practice or native wrapper. Keep these as proposals pending a product decision.
