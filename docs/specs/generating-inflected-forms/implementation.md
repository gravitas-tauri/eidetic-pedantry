# Generating inflected forms and drill cards — implementation

Status: current. [Behaviour and acceptance examples](behaviour.md).

## Boundaries

Follow [Layer boundaries](../../development/layer-boundaries.md). Generation is a pure TypeScript capability in `src/core`. Both consumers use the same generator so the answers offered for practice match the forms available for inspection.

| Layer | Responsibility |
| --- | --- |
| core | Define the language pack interface, the French and German packs and generation from a read-only input. Reuse the existing lexeme and link types. Keep scheduling, event reduction and stored card types unchanged. |
| infra | Existing adapters supply saved lexemes to callers. No new lookup, storage schema, backup field or migration. |
| modules | The form viewer and drill card selector supply the current note, link and saved lexeme and present results. Loading, failed reads, cancellation and discarding late results belong to those tasks. |
| app | No route, service or network dependency. Bundle the French and German packs as static code and data. |

## Design

### Resolve the word (R1, R6)

Accept the target language, requested lexeme ID, active link for the note and saved lexeme as one snapshot. Compare the requested ID with both the link and saved copy and verify the language. Return a distinct unavailable result on mismatch. The lexicon version and removal marker are metadata. Never use the note text as a lookup key here.

### Resolve the features (R3–R7)

Call [generateInflectedForms](../../../src/core/grammar/index.ts) with a snapshot. Omit `selections` to enumerate slots, or pass an array of `{ kind, features }` pairs to filter them. An empty array selects nothing. The response carries the shared lexeme ID. Each result carries the selection and its status.

The registry selects a pack by target language. Each pack implements `inflectedForms` and returns an ordered list of [InflectedFormResult](../../../src/core/grammar/inflectedForms.ts) values. The shared selector indexes requests by drill kind and feature key, consumes each match once in pack order and appends unmatched requests as `unsupported`. A missing pack returns `unsupported` for the whole request. Gaps in supported selections carry a typed reason and never throw.

The [French](../../../src/core/grammar/fr/inflectedForms.ts) and [German](../../../src/core/grammar/de/inflectedForms.ts) generators read the existing [Lexeme.forms](../../../src/core/lexicon/lexeme.ts) field. Its keys describe combinations of features. Lexeme-wide traits such as auxiliary choice and reflexive use come from `tags`.

| French input | Mapping |
| --- | --- |
| Noun | Read gender, `plural-only` and `forms.pl`. Keep article choice separate from the plural lookup. |
| Adjective | Map `f.sg`, `m.pl`, `f.pl`. Include `pl` for both plural selections. |
| Present indicative | Read `ind.pres.<person>.<number>` with persons 1–3 and numbers `sg`, `pl`. Keep subject text separate from answer text. |
| Reflexive | Branch on `reflexive-only` before `reflexive`. Exclude pronoun-bearing variants from plain prompts. For each `reflexive` variant, check for the expected pronoun followed by a space or its elided spelling with a straight or curly apostrophe. Apply elision only when adding a pronoun. Share the French elision decision between articles and pronouns, with an explicit unknown result. |
| Passé composé | Inspect the complete set of `aux:avoir` and `aux:etre` tags. Combine the pack's six auxiliary forms with `ptcp.past`. No second lexeme read. |

Treat an absent or empty array as missing data. Deduplicate nonblank strings in source order. Keep the saved arrays immutable. Use explicit pack order for questions, independent of object property order and locale.

| German input | Mapping |
| --- | --- |
| Noun | Use `def.<case>.<number>` for article selections. Read noun forms from `<case>.<number>` except nominative plural (`pl`). |
| Adjective | Expand compact positive forms with [adjectiveForms](../../../src/core/grammar/de/adjectives.ts), preserving explicit overrides. Read declension, case and gender/number keys such as `weak.dat.pl`. |
| Verb | Read `ind.pres` and `ind.pret` by person and number. Combine `ptcp.past` with the local table selected by `aux:haben` or `aux:sein`. |

Use the [extracted verb tags](../linking-notes-to-lexemes/implementation.md) on the saved copy. For German, `reflexive` alone gives `Reflexive use unclear`. With `plain-use`, generate plain forms. With `reflexive-only`, require one pronoun case. Discard pronoun-first forms before choosing split variants. Keep an existing pronoun after the finite verb or insert it there. Strip a leading `sich` from participles before combining them with the auxiliary and personal pronoun. For separable verbs use the split main-clause variant. No auxiliary or lexical lookup is needed.

### Produce questions (R2, R7)

Return the lexeme ID, drill kind, grammatical features, prompt and accepted answers. Keep a structured selection separate from rendered text. Use `ind.pres.1.pl` for the plain present and `reflexive.ind.pres.1.pl` for its reflexive counterpart. Compound keys start with `ind.pc.` in French and `ind.perf.` in German. For example, the selection for *avons* identifies `fr:avoir:verb`, conjugation, indicative, present, first person, plural and plain use. The corresponding reflexive selection has a different identity. Exclude prompt text, answer spelling, array position and lexicon version from identity.

This identifies a question within a note. Drill card creation must also distinguish two notes linked to the same lexeme. It owns persistent references, deck membership and the event that creates a card. [CardRecord and cardSides](../../../src/core/model/index.ts) currently lack a grammatical selection and rendering for drill cards. The same-deck check also needs a decision for separate drill decks. Resolve these before persisting questions. Regeneration reconciles existing schedules.

## Cost and limits

For one lexeme, index the requested selections once and traverse the pack's ordered selections once. With sets for duplicate removal, expected work is linear in the number of requested and supported selections plus the text read and produced. Temporary space includes the full set of generated results before filtering, the selection index and any expanded German adjective table. No scan of the deck, event log or lexicon is required.

The lexicon does not distinguish pronunciations from written variants once both are stored under the same feature key. In the [French snapshot for manger](../../../public/lexicon/fr/2026-10-01/ma-n.json), the first person singular includes both *mange* and *mɑ̃ʒ*. This is a source-quality risk for written answers. Verify the extraction against the source before release and add a builder regression test for confirmed contamination. Keep that correction separate from French conjugation rules.

## Related documents

Keep the [spec index](../README.md), [lexeme linking](../linking-notes-to-lexemes/behaviour.md) and [language pack guide](../../development/adding-a-language-pack.md) aligned with the generator entry point. Use the [glossary](../../glossary.md) for grammatical terms.

## Verification

Run `npm test -- tests/inflectedForms.test.ts` for the [generator tests](../../../tests/inflectedForms.test.ts). Use [shared fixtures](../../../tests/fixtures.ts). Keep expected prompts and answers literal and independent of the pack. Use small explicit records for malformed input. Run entirely offline.

| Examples | Checks |
| --- | --- |
| 1–2 | Assert the exact compound components and all six prompts and answers. Reverse and duplicate selections. Freeze inputs and run twice. |
| 3–4, 4a, 9 | Cover alternative and invariant plurals, plural-only nouns, both genders, shared adjective plurals, elision, unknown initial sound and both reflexive tags. |
| 5, 10 | Compare structured identities across equal spellings, a lexicon refresh and a removed lexeme. Verify an empty selection and no input mutation. |
| 6 | Exercise missing link, changed ID, wrong language and absent saved copy. |
| 7–8 | Exercise missing pack, unsupported combination, missing or empty forms, absent and conflicting auxiliary tags, and mixed results. |
| 11 | Check the article and noun independently against *Haus*. Compare compact *gut* with explicit adjective data. |
| 12 | Check the shipped *gehen* entry and refreshed *machen* data and a synthetic conflicting auxiliary choice. |
| 13–14 | Check the recorded *sputen* paradigm and every person and tense of *erholen*, ambiguous reflexive use and the existing plain *machen* questions. |

Cross-check the auxiliary table against the shipped *avoir* lexeme. Check the dependency boundary with the project's lint and type checks. UI and storage integration tests cover viewing inflected forms and saving drill cards.
