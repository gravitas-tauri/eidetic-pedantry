---
id: BUG-05
title: Separate French grammar annotations from target text and match recorded plurals
labels: bug
---

A learner importing `les Touaregs (m./f. pl.)` should see **les Touaregs** as the French target text. Keep the grammar separately on the note and use it to help find the word in the lexicon.

This affects note capture and editing (#26, #27), Simple import (#30, #106) and lexeme lookup and linking (#100, #39, #102).

## Steps to reproduce

1. Import the [French–German sample](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/data/fr-de/a-plus-2-unite-2.csv#L4) with French as target and German as base.
2. Open **Edit note** for the entry with meaning *die Tuareg*.
3. The target text contains `les Touaregs (m./f. pl.)`. The Word section shows “No match in the French lexicon 2026-10-01”.

## Behaviour

- Keep the article, capitalisation and plural spelling in the target text. Record the annotation separately and show its interpretation in Edit note. The part of speech is noun, the gender is masculine or feminine and the grammatical number is plural. The annotation is a hint supplied by the learner, independent of any lexeme link.
- The [French cleaning rules](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/src/core/lexicon/clean.ts) already extract these hints. The [lookup](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/src/infra/lexicon/fetchLexicon.ts) compares *Touaregs* only with lemmas. The [published lexicon](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/public/lexicon/fr/2026-10-01/to.json) records *touaregs* as a plural of the noun *touareg* and as a masculine plural of the adjective *touareg*.
- Use recorded plural forms as well as lemma matches for a plural lookup. Rank compatible candidates first. Spelling and grammatical hints alone cannot establish the intended meaning. Keep ambiguous matches available for the learner to choose.

## Acceptance criteria

- [ ] Simple import and manual entry of `les Touaregs (m./f. pl.)` produce target text `les Touaregs`. The meaning, context and source are unchanged.
- [ ] Edit note shows the noun, gender and plural information separately. Saving and reopening the note offline retains it even without a link.
- [ ] With French lexicon 2026-10-01, offer the noun before the adjective. Neither is linked automatically. Do not invent a lemma by removing a final letter.
- [ ] Cover `les Berbères (m./f. pl.)` from the same file. Preserve unrecognised parenthetical text and leave unrelated notes alone.
- [ ] A missing match leaves the target text and grammar intact. Editing an existing note preserves scheduling and review history.
- [ ] Update the import, note editing and linking specifications and add regression tests for the sample and ambiguous matches.

## Open questions

- How should existing annotated notes be handled? Prefer showing the split for review on edit and saving it only on confirmation.
- How should separately recorded grammar round-trip through backup and note export? Specify this before removing annotations from stored text so recovery remains lossless.
