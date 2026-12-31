---
id: BUG-10
title: Keep the selected lexeme when a background check finishes
labels: bug, ui
---

While a learner is changing a lexeme link in Edit note, a background lexicon check can silently reset their selection. Pressing Link can then leave the wrong meaning linked to the note.

This affects the link choices from #39 during background checks from #100.

## Reproduction

1. Open a French note for *livre* linked to the feminine noun. Delay the background lexicon response.
2. Choose Change and select the masculine noun.
3. Let the check finish before pressing Link. Both nouns are still available, but the selection returns to the feminine noun.

## Expected behaviour

- [ ] Keep the learner’s selected lexeme and keyboard focus when the same matches return, even in a different order.
- [ ] Pressing Link in the example saves the masculine noun. Cancelling leaves the feminine noun linked.
- [ ] If the selected lexeme disappears, require a new choice before linking a replacement.

## Relevant specs

- [Linking notes to lexemes, J5 and J6](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/behaviour.md)
- [Lexicon checks and link persistence](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/implementation.md)
- [Note editing and inherited grammar](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/note-editing/behaviour.md)
- [Note editor implementation](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/note-editing/implementation.md)
