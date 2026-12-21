# Generating inflected forms and drill cards — implementation

Status: planned. Issue: [FD-19 #24](https://github.com/gravitas-tauri/eidetic-pedantry/issues/24). [Behaviour and acceptance scenarios](behaviour.md).

## Boundaries

Follow [Project structure](../../PROJECT_STRUCTURE.md). FD-19 is a pure TypeScript capability in `src/core`. Both consumers use the same generator so the answers offered for practice match the forms available for inspection.

| Layer | Responsibility |
| --- | --- |
| core | Define the language pack interface, the French pack and generation from a read-only input. Reuse the existing lexeme and link types. Keep scheduling, event reduction and stored card types unchanged. |
| infra | Existing adapters supply saved lexemes to callers. No new lookup, storage schema, backup field or migration. |
| modules | UC-15 and UC-16 supply the current note, link and saved lexeme and present results. Loading, failed reads, cancellation and discarding late results belong to those tasks. |
| app | No route, service or network dependency. Bundle the French pack as static code and data. |

## Design

### Resolve the word (J1.2, J2.2, E1)

Accept the target language, requested lexeme ID, active link for the note and saved lexeme as one snapshot. Compare the requested ID with both the link and saved copy and verify the language. Return a distinct unavailable result on mismatch. The lexicon version and removal marker are metadata. Never use the note text as a lookup key here.

### Resolve the features (J1.3–4, J2.2, E2, E3)

Use a small registry keyed by target language code. A language pack enumerates its supported selections in display order for a lexeme and resolves a selection into forms and question content. Keep language-specific feature combinations, labels and data mappings inside the pack. The common code handles ordering, duplicate selections and per-selection failures. Represent unsupported selections and missing evidence separately with typed reasons. Expected gaps do not throw.

Use [Lexeme](../../../src/core/lexicon/lexeme.ts) and the [lexicon builder's feature keys](../../../src/core/lexicon/wiktextract.ts) directly. Do not import the builder into the runtime.

| French input | Mapping |
| --- | --- |
| Noun | Read gender, `plural-only` and `forms.pl`. Keep article choice separate from the plural lookup. |
| Adjective | Map `f.sg`, `m.pl`, `f.pl`. Include `pl` for both plural selections. |
| Present indicative | Read `ind.pres.<person>.<number>` with persons 1–3 and numbers `sg`, `pl`. Keep subject text separate from answer text. |
| Reflexive | Branch on `reflexive-only` before `reflexive`. Apply elision to the next spoken word. Share the French elision decision between articles and pronouns, with an explicit unknown result. |
| Passé composé | Inspect the complete set of `aux:avoir` and `aux:etre` tags. Combine the pack's six auxiliary forms with `ptcp.past`. No second lexeme read. |

Treat an absent or empty array as missing data. Deduplicate nonblank strings in source order. Keep the saved arrays immutable. Use explicit pack order for questions, independent of object property order and locale.

### Produce questions (J2.3)

Return the lexeme ID, drill kind, grammatical features, prompt and accepted answers. Keep a structured selection separate from rendered text. For example, the selection for *avons* identifies `fr:avoir:verb`, conjugation, indicative, present, first person, plural and plain use. The corresponding reflexive selection has a different identity. Exclude prompt text, answer spelling, array position and lexicon version from identity.

This identifies a question within a note. UC-16 must also distinguish two notes linked to the same lexeme. It owns persistent references, deck membership and the event that creates a card. [CardRecord and cardSides](../../../src/core/model/index.ts) currently lack a grammatical selection and rendering for drill cards. The same-deck check also needs a decision for separate drill decks. Resolve these in UC-16 before persisting questions. UC-17 owns reconciliation with existing schedules.

## Cost and limits

For one lexeme, index the requested selections once and traverse the pack's ordered selections once. With sets for duplicate removal, expected work is linear in the number of requested and supported selections plus the text read and produced. Temporary space covers the selection sets and returned text. No scan of the deck, event log or lexicon is required.

The lexicon does not distinguish pronunciations from written variants once both are stored under the same feature key. In the [French snapshot for manger](../../../public/lexicon/fr/2026-10-01/ma-n.json), the first person singular includes both *mange* and *mɑ̃ʒ*. This is a source-quality risk for written answers. Verify the extraction against the source before release and add a builder regression test for confirmed contamination. Keep that correction separate from French conjugation rules.

## Verification

Use Vitest and [shared fixtures](../../../tests/fixtures.ts). Keep expected prompts and answers literal and independent of the pack. Use small explicit records for malformed input. Run entirely offline.

| Scenarios | Tests |
| --- | --- |
| 1–2 | Assert the exact compound components and all six prompts and answers. Reverse and duplicate selections. Freeze inputs and run twice. |
| 3–4, 9 | Cover alternative and invariant plurals, plural-only nouns, both genders, shared adjective plurals, elision, unknown initial sound and both reflexive tags. |
| 5, 10 | Compare structured identities across equal spellings, a lexicon refresh and a removed lexeme. Verify an empty selection and no input mutation. |
| 6 | Exercise missing link, changed ID, wrong language and absent saved copy. |
| 7–8 | Exercise missing pack, unsupported combination, missing or empty forms, absent and conflicting auxiliary tags, and mixed results. |

Cross-check the auxiliary table against the shipped *avoir* lexeme in a separate data test. Check the dependency boundary with the project's lint and type checks. UI and storage integration tests belong to UC-15 and UC-16.

## Documents to update

- Link this topic from [linking notes to lexemes](../linking-notes-to-lexemes/behaviour.md) and describe the core location in [Project structure](../../PROJECT_STRUCTURE.md) once implemented.
- Keep the [glossary](../../glossary.md) distinction between inflected forms and drill questions. Resolve the UC-16 wording through the [issue workflow](../../issues/AGENTS.md) after the alternatives decision.
