---
id: FD-25
title: Saved lexemes in backup, restore and purge
labels: foundation
phase: 1
depends-on: UC-14
---

Backups include saved lexemes, so links keep their grammar data after a restore, even if the lexicon has since dropped the word. Changes behaviour from #56 (UC-31), #57 (UC-32) and the backup format in #19 (FD-14). This covers journey J7 and exception path E16 of the [linking spec](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/behaviour.md), increment 5 of its [implementation](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/implementation.md).

## Behaviour

- Backup format version 2 adds the device's saved lexemes alongside the events and settings. Version 1 backups are still read.
- Restore adds link events with the other events, and adds saved lexemes this device lacks or holds in an older lexicon version, in the same commit.
- After a restore, Edit note shows each link from the saved copy without fetching, offline included. Saved lexemes are refreshed at the next online start.
- A linked note with no saved copy whose ID is no longer in the lexicon shows "Word not found in the lexicon" with **Change** and **Unlink**, and appears under "Check links".
- Purge local data also removes saved lexemes and lexicon checks.

## Acceptance criteria

- [ ] A version 2 backup round-trips onto an empty device offline with every link shown.
- [ ] A version 1 backup restores unchanged.
- [ ] Restore keeps the newer of two saved copies of the same lexeme.
- [ ] Purge leaves no saved lexemes or checks.

## Out of scope

- Sync.
