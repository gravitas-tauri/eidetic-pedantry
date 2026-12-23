---
update: #137
base: 7a1fab9e3550295d70860d59d2a612e1a61b161809a41afbeb30a9e97be45d79
title: Exclude pronunciation transcriptions from written French inflected forms
labels: bug, audio
phase: 4
depends-on: 
---

The French lexicon lists the pronunciation *mɑ̃ʒ* as an alternative spelling of *mange*. A learner practising “manger · présent de l’indicatif · je ___” should have only *mange* as the written answer. The generator in #24 accepts every recorded alternative, so this data error reaches drill questions.

## Reproduce

Open the [published French lexicon file](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/public/lexicon/fr/2026-10-01/ma-n.json) and find `fr:manger:verb`. Inspect the first person singular of the present indicative and subjunctive.

| Feature | Published answers | Expected written answers |
| --- | --- | --- |
| `ind.pres.1.sg` | `["mange", "mɑ̃ʒ"]` | `["mange"]` |
| `sub.pres.1.sg` | `["mange", "mɑ̃ʒ"]` | `["mange"]` |

## Source evidence

The 2026-10-01 Kaikki Wiktextract extract supplies *mange* and *mɑ̃ʒ* as separate `form` values with identical grammatical tags and `source: "conjugation"` for each affected feature. Neither record has an `ipa` field. Other records for the same verb, including the third person singular present indicative, correctly pair `form: "mange"` with `ipa: "/mɑ̃ʒ/"`. Dropping every record with an `ipa` field would lose valid spellings and leave the two offending entries intact.

## Relevant specs

- [Linking notes to lexemes — behaviour](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/behaviour.md) — J1.3 excludes pronunciation, J2 covers publishing updates and J6 covers refreshing saved lexemes.
- [Linking notes to lexemes — implementation](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/implementation.md) — French extraction, feature keys and versioned files.

## Acceptance criteria

- [ ] Reproduce the source pattern in a small offline builder regression test, including a valid written form with separate IPA metadata.
- [ ] Correct the French lexicon build so both affected features of *manger* contain only *mange*. Check the rest of the French extract for the same pattern and report the scope of confirmed corrections.
- [ ] Preserve genuine written alternatives in source order, including *travaux* and *travails* for *travail*. Retain accented spellings and valid forms that carry pronunciation metadata.
- [ ] Publish the corrected French data through the versioned update process. Verify the generated files and confirm that a linked copy of *manger* receives the correction through normal refresh without changing its lexeme ID or note link.

## Out of scope

Changes to answer grading, spelling filters in the drill generator, pronunciation exercises and edits to user notes or review history.

