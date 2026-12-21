# Review comment log

Record each finding with its source, verdict, evidence and a check that could catch similar issues before opening a PR. Keep rejected findings too, with the reason.

## 2026-12-21 · German language pack · Greptile P1

**Merging adjectives loses forms**

**Verdict — Valid.** Compacting a complete adjective table before merging a second entry with the same ID removes regular forms from the input to the merge. An explicit variant then overrides the generated form during expansion. This violates the [merged entries rule](specs/linking-notes-to-lexemes/behaviour.md#lexemes).

**Evidence.** The regression test failed before the fix. A complete table for *groß* followed by a partial entry for *grosser* returned only *grosser* for the strong nominative masculine singular. The full dump comparison had passed because it did not exercise this combination.

**Resolution.** Merge full entries first. Apply the language pack’s optional compaction step to the merged lexeme.

**Pre-PR check.** For any compact representation, combine a complete record and a partial exception with the same ID in both orders. Expand the result and verify that both values survive in first-seen order. [German regression test](../tests/german.test.ts) covers *großer* and *grosser*.

## 2026-12-21 · German language pack · Greptile P2

**Dropped forms go unreported**

**Verdict — Valid.** German extraction returned an empty list of unmapped forms even when it could not assign a feature key. That prevented the updater from [reporting gaps in the mapping](specs/linking-notes-to-lexemes/implementation.md).

**Evidence.** Before the fix the updater emitted no warning for a fixture with four unsupported forms. The German extract dated 2026-10-01 produced 123,521 unmapped occurrences after the fix. This counts source occurrences, including repeated predicative forms, rather than distinct missing words.

**Resolution.** Report each unsupported form by part of speech and sorted tags. Exclude metadata, deliberately skipped variants, compound constructions and forms marked archaic, obsolete or nonstandard. The generated German files remained byte-identical.

**Pre-PR check.** Run a mixed fixture through the updater. Include supported forms, unsupported forms with reordered tags and deliberate omissions. Assert the warning total and grouped counts as well as the published output. See the [updater regression test](../tests/lexicon-update.test.ts).
