---
id: BUG-16
title: Let sync carry changes to suspended and buried cards
labels: bug, data
phase: 3
---

Suspending or burying a card saves a setting with no history or time of change. Sync stops when two copies of such a setting differ, because it cannot tell which is newer. Ordinary use would cause this, with no action that clears it. Sync is not available to users yet, so this needs settling before exchanges are enabled.

- A person suspends a card, syncs, then makes it active again. The device now disagrees with its own earlier copy on Drive.
- A person buries a card on one device and suspends it on the other.

A rarer case affects saved lexemes. When a word leaves the lexicon, each device keeps its last contents and marks them with the new version. Devices that last saved different contents then disagree at the same version. Later lexicon updates do not clear this, because each device marks its own copy again.

## Relevant specs

- [Syncing data, R2 and R3](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/syncing-data/behaviour.md)
- [Study session](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/study-session/implementation.md)
- [Restore a backup, combining rules](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/restore-backup/behaviour.md#combining-rules)

## Open questions

- Should suspending, burying and reactivating a card be recorded in history so the later change can be recognised?
- When two devices change the same card independently, does one choice win or does the person decide?
- Which contents should both devices keep for a word that has left the lexicon?

## Out of scope

- Settings the app does not recognise. Sync still stops when these differ.
