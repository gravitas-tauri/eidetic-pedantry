---
id: FD-26
title: Preserve deck creation, renaming and deletion in backups and restores
labels: foundation
phase: 1
depends-on: UC-09
---

Learners can recover their decks from a JSON backup after managing them in #34. Extends the format in #19, backup export in #56 and restore in #57. Keep the language choices from #97.

## Behaviour

- Include empty decks and the full history of deck creation, renaming and deletion in JSON backups. Preserve deck identity, language pairs and note ownership.
- Recognise deck deletion in backup validation, restore previews and replay. Restoring an older backup must not bring a deleted deck back to life.
- Check the merged history before writing. Reject invalid results such as deletion of Default, orphaned notes or conflicting language pairs. Explain the conflict and leave local data intact.
- Keep existing supported backups readable. Deliver deletion support alongside #34 so every saved action can be recovered.

## Acceptance criteria

- [ ] Back up and restore an empty deck and a renamed populated deck. Names, IDs, language pairs, notes, cards and review history match the original.
- [ ] Delete an empty deck and reuse its name. Restore the backup twice. Only the replacement is visible and both identities remain in history.
- [ ] Merge a backup from before deletion into the same library. The deleted deck stays deleted.
- [ ] A conflicting deletion and note addition from separate copies cannot silently lose a note. A rejected restore writes nothing.
- [ ] A supported backup without deletion events restores with a non-English base language on Default.

## Out of scope

- Changing CSV or TSV note exports (#86). Rows carry the owning deck’s language codes. JSON preserves deck membership and history.
- Assigning notes to decks (#35) and managing combined or filtered groups.

## Open questions

- How should restore handle two distinct live decks with the same name? Propose rejecting the merge with an explanation so neither deck is silently combined or renamed.
