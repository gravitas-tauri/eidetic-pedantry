---
update: #149
base: 2552b9bac6b97b04af8eab2b7e79a73ead392154262cd893a4e728d792f963b1
title: Organise notes in the Library independently of study decks
labels: organize, study, usecase
phase: 4
depends-on: 
---

Probably redundant after #53 and #134. A note stays in its source deck and can participate in multiple saved filters, sharing one schedule per question. Tags can express hand-picked groups. Review the remaining need before implementing a separate Library model.

## Relevant specs

- [Managing decks](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/managing-decks/behaviour.md)
- [Deck ownership and language pairs](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/choosing-deck-languages/behaviour.md)
- [Note editing and card type choices](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/note-editing/behaviour.md)
- [Study sessions](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/study-session/behaviour.md)
- [Scheduling](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/scheduling/behaviour.md)
- [Backup formats](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/file-formats/behaviour.md) and [restore](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/restore-backup/behaviour.md)

## Acceptance criteria

- [ ] Verify that one note can be practised across several saved filters without moving it, duplicating cards or splitting review history.
- [ ] Check whether tags and saved filters cover manual grouping and reorganisation across source decks.
- [ ] If these journeys are covered, close as redundant. Otherwise document a concrete unmet journey before proposing ownership changes or migrations.
