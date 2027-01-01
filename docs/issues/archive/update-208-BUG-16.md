---
update: #208
base: 30602249464016df53a382abb1046ca8bcfffd919781fbe397ac60ac206cc7a6
title: Let sync carry changes to suspended and buried cards
labels: bug, data
phase: 3
depends-on: 
---

Suspending or burying a card saves a setting with no history or time of change. Sync stops when two copies of such a setting differ, because it cannot tell which is newer. Ordinary use would cause this, with no action that clears it. Sync is not available to users yet. Fix this before it is released for personal data.

- A person suspends a card, syncs, then makes it active again. The device now disagrees with its own earlier copy on Drive.
- A person buries a card on one device and suspends it on the other.

A rarer case affects saved lexemes. When a word leaves the lexicon, each device keeps its last contents and marks them with the new version. Devices that last saved different contents then disagree at the same version. Later lexicon updates do not clear this, because each device marks its own copy again.

## Relevant specs

- [Syncing data, R2 and R3](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/syncing-data/behaviour.md)
- [Study session](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/study-session/implementation.md)
- [Restore a backup, combining rules](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/restore-backup/behaviour.md#combining-rules)

## Behaviour

- Suspending, burying and reactivating a card are recorded in history with their time. Sync carries them to every device.
- A card hidden before such changes were recorded keeps its state. That state has no time, so any recorded change replaces it.
- If two devices change the same card independently, nobody is asked. Suspending wins over burying, as it does on one device. Otherwise the later change wins.
- If devices hold different contents for a word that has left the lexicon, nobody is asked. Every device picks the same copy by a fixed rule.

## Examples

- [ ] Suspend a card, sync, then make it active and sync again. Sync finishes and the card is active on both devices.
- [ ] The phone suspends a card and the laptop buries it later. After both sync, it is suspended on both.
- [ ] The phone suspends a card and the laptop, which already had it suspended, makes it active later. After both sync, it is active on both.
- [ ] Two devices hold different contents for a word that has left the lexicon. Both sync without a question and hold the same contents.
- [ ] A card suspended before this change stays suspended, and can still be made active.

## Out of scope

- Settings the app does not recognise. Sync still stops when these differ.

