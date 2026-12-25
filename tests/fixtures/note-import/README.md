# Note import examples

Run `npx vitest run tests/note-import-mapping.test.ts` from the project root.
The [mapping rules](../../../docs/specs/note-importing/behaviour.md#german-and-french-word-mapping) describe the intended behaviour.
[The tests](../../note-import-mapping.test.ts) specify the expected note text and link decisions.
The small dictionary supplies fixed candidates to the real lookup code. No download or published lexicon is required.

| File | Expected outcome with the fixture dictionary |
| --- | --- |
| de-en.csv | 12 notes. Nine links, one ambiguous word, one missing word and one spelling requiring confirmation. |
| fr-de.csv | 16 rows produce 17 notes. Twelve links, one ambiguous word and four skipped expressions. Removing the adjective evidence keeps the full expression unlinked. |
| precedence-fr.csv | Explicit French labels and column values control selection. Test articles, competing clues, reflexives, plain and parenthesised placeholders and literal alternatives. |
| precedence-de.csv | Combine explicit labels, override articles and pronouns and merge an inferred duplicate with an explicit noun. |
| duplicates.csv | Keep rows 8, 9, 7 and 5 in group order. Remove 2, 3, 4 and 6 respectively. |
| extra-field.csv | Reject the batch at line 3, character 16, field 4. |
| invalid-de.csv | Reject rows 3–7. The valid first row cannot hide a malformed duplicate. |
| invalid-fr.csv | Reject rows 2–5. The first conflict is on physical line 3 because the translation contains a newline. |
| app-v2.csv | Skip the unresolved alternative, link the single verb and offer both candidates for the annotated plural. Version 2 has no explicit grammar field. |
| app-v3.csv | The negative separability hint permits mixed-use übersetzen and requires review for anfangen. |

These examples test interpretation and candidate selection. A change to a published dictionary can affect real-world coverage without changing any expected outcome here.
