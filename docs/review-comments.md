# Review comment log

Record each finding with its source, verdict, evidence and a check that could catch similar issues before opening a PR. Keep rejected findings too, with the reason.

## 2026-12-21 · German language pack · Greptile P1

**Merging adjectives loses forms**

**Verdict — Valid.** Compacting a complete adjective table before merging a second entry with the same ID removes regular forms from the input to the merge. An explicit variant then overrides the generated form during expansion. This violates the [merged entries rule](specs/linking-notes-to-lexemes/behaviour.md#lexemes).

**Evidence.** The regression test failed before the fix. A complete table for *groß* followed by a partial entry for *grosser* returned only *grosser* for the strong nominative masculine singular. The full dump comparison had passed because it did not exercise this combination.

**Resolution.** Merge full entries first. Apply the language pack’s optional compaction step to the merged lexeme.

**Pre-PR check.** For any compact representation, combine a complete record and a partial exception with the same ID in both orders. Expand the result and verify that both values survive in first-seen order. [German regression test](../tests/german.test.ts) covers *großer* and *grosser*.
