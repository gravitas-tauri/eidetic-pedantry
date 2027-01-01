# Review comment log

Check the evidence for each finding. Record the source, severity if supplied, evidence, verdict, resolution or outstanding action, and a concrete check to run before opening a pull request. Keep rejected findings with the reason. Update the existing entry when the same finding recurs.

## 2027-01-01 · Busy message after another window succeeds · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/204#discussion_r5117414414)

**Verdict — Valid.** A window replaces its outcome with another window's success only if the confirmation time is later. That time is taken just before the final local commit. A request in between is reported as busy, and the message stays after the other window succeeds.

**Resolution.** Accept without change. The gap lasts only for one local commit, so the trigger is contrived. The last synced time is still correct and the next exchange replaces the message.

**Pre-PR check.** When comparing times from two windows, check whether each is taken before or after its commit.

## 2027-01-01 · Automatic sync after another window resolves a problem · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/204)

**Verdict — Valid.** Showing another window's success leaves this window's triggers waiting for the person, so local changes and the end of a session start no exchange.

**Resolution.** Accept without change. It needs two windows side by side and a blocking problem. Returning to the window, reconnecting or **Sync now** exchanges again, and changes stay pending until then.

**Pre-PR check.** When updating visible state from storage, check whether other state in the same window depends on the same outcome.

## 2027-01-01 · Rejection promised after every removal · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/196)

**Verdict — Valid.** The comment on `exchangeHistory` said that removing the store always rejects. A provider failure can return an ordinary result before the exchange reaches local storage again. Nothing is written or uploaded either way.

**Resolution.** Say that the next local step rejects and that rejection is not a signal of removal. Otherwise app wiring could rely on it.

**Pre-PR check.** When documenting how an interrupted operation ends, trace each early return as well as the failing step.

## 2027-01-01 · Glossary markup in the local storage spec · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/191#discussion_r5113456666)

**Verdict — Valid.** The added sentence uses “sync” and “saved lexeme” without bold or a glossary link.

**Resolution.** Accept without change. The [triage guide](triage.md) rates missing glossary links as minor, and the sentence is clear without them.

**Recurrence.** [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/213#discussion_r5118098896) asked for bold “deck” in two added lines of the navigation implementation notes. Valid, accepted without change. The sentences are clear without it. Rated minor.

**Recurrence.** [CodeRabbit Trivial](https://github.com/gravitas-tauri/eidetic-pedantry/pull/222#discussion_r5118978373) asked for bold “card”, “session” and “backup” in a table row of the restore implementation notes. Valid, accepted without change. The row is clear without it. Rated minor.

**Pre-PR check.** Mark up glossary terms when writing new spec sentences.

## 2027-01-01 · Several requirements in one list item · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/191#discussion_r5113456673)

**Verdict — Valid.** The capture and commit items each hold several related requirements.

**Resolution.** Accept without change. This is formatting only, and the surrounding items use the same grouping. Nothing is ambiguous.

**Pre-PR check.** Consider a separate item for each requirement when drafting a spec.

## 2026-12-31 · French nouns with both genders · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/177#discussion_r5105981066)

**Verdict — Valid.** An elided article hid the gender of élève because only single genders had labels.

**Resolution.** Give mf a French label on the revealed answer.

**Pre-PR check.** Verify both genders appear only on reveal for l’élève.

## 2026-12-31 · German impersonal subjects after refresh · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/177#discussion_r5105981061)

**Verdict — Valid.** Losing the third-person form can also remove the impersonal tag. The saved answer then appeared with er.

**Resolution.** Use the stored subject when the dictionary lacks that form. Use the current tag when the form exists.

**Pre-PR check.** Refresh hageln with an incomplete entry and check es hagelt and es hagelte offline.

## 2026-12-31 · Empty preview rows · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/177#discussion_r5105981055)

**Verdict — Valid.** A noun without a plural showed only “No eligible questions” in a Plural preview.

**Resolution.** Show the target text in empty rows. Keep populated prompts on the shared card face.

**Pre-PR check.** Preview two nouns with only one recorded plural and verify that the empty row names the other noun.

## 2026-12-31 · Concurrent link-only saves · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/176#discussion_r5104153392)

**Verdict — Valid.** A concurrent meaning edit escaped the link-only guard and could leave Study displaying the old meaning.

**Resolution.** Compare the complete expected note inside the link transaction without writing a redundant note edit.

**Pre-PR check.** Edit the meaning in another window before saving a lexeme choice and verify that the stale draft stays open and no link is written.

## 2026-12-31 · Focus during lexeme refresh · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/176#discussion_r5104153388)

**Verdict — Valid.** Replacing candidates during a background check could remove the focused button and leave focus on the document body.

**Resolution.** Recover focus in the same note or at a surviving row or count, only when the focused control disappears.

**Pre-PR check.** Focus a candidate, refresh with and without that candidate and verify the resulting focus.

## 2026-12-31 · Offline import preview · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/176#discussion_r5104153377)

**Verdict — Valid.** The preview instructions required a connection even when cached files cover the entire lookup.

**Resolution.** Start the check for a complete language pair with a supported target language, regardless of connectivity.

**Pre-PR check.** Compare the import start condition with the cached lookup and cache miss rules.

## 2026-12-30 · German article alternatives · [CodeRabbit Trivial](https://github.com/gravitas-tauri/eidetic-pedantry/pull/175)

**Verdict — Valid.** The shared matcher recognises two alternatives specific to German articles. Another language with different alternatives might need a core change.

**Resolution.** Accept without change. This maintainability suggestion has no current effect on matching and moving the rules would change the pack interface.

**Pre-PR check.** When adding another language, check whether its constraints can remain entirely within its pack.

## 2026-12-30 · Import during a slow lookup · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/175#discussion_r5102323152)

**Verdict — Valid.** An unresolved dictionary request disabled Import indefinitely.

**Resolution.** Offer Cancel check during lookup and return focus to the local preview action.

**Pre-PR check.** Cancel a pending check, complete the stale request and verify the original notes import without links.

## 2026-12-30 · Partial automatic linking · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/175#discussion_r5102323148)

**Verdict — Valid.** An unavailable second file discarded the completed first lookup and its offline choices.

**Resolution.** Write the staged batch before returning an incomplete pass and carry its count through a retry.

**Pre-PR check.** Fail the second download. Verify the first check and link before retry, then confirm two links in total.

## 2026-12-30 · Removed words and inherited grammar · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/175#discussion_r5102323137)

**Verdict — Valid.** The removal warning masked a spelling mismatch and let avoir inherit noun defaults from oasis.

**Resolution.** Check compatibility separately from the displayed warning.

**Pre-PR check.** Change the target with the saved entry present and removed. Verify that neither mismatch supplies defaults.

## 2026-12-30 · Concurrent hint correction · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/175#discussion_r5102323122)

**Verdict — Valid.** A meaning-only edit in another window made a later hint correction fail repeatedly with generic retry feedback.

**Resolution.** Return the normal link conflict result for a stale baseline so the caller can reload.

**Pre-PR check.** Change just the meaning between lookup and linking in both adapters. Verify the conflict and preserved meaning.

## 2026-12-30 · Legacy label evidence · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/175#discussion_r5102323112)

**Verdict — Valid.** A saved Ferien (sg.) without structured hints could link to a plural-only entry.

**Resolution.** Use extracted hints and wording for automatic compatibility checks.

**Pre-PR check.** Check a legacy singular label against plural-only Ferien and a French verb label against a noun.

## 2026-12-30 · Study editor during refresh · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/175#discussion_r5102323105)

**Verdict — Valid.** A slow grammar read let someone type into the saved editor before it closed, losing those edits.

**Resolution.** Keep the editor busy after a successful session save until the parent closes it.

**Pre-PR check.** Delay the grammar read, verify the fields are disabled and check answer focus after completion.

## 2026-12-30 · Review findings without a conversation · [CodeRabbit Major](https://github.com/gravitas-tauri/eidetic-pedantry/pull/174#discussion_r5101772481)

**Verdict — Valid.** The PR wait read only open conversations. Summaries on two of five earlier reviews contained findings with no conversation.

**Resolution.** Return findings that appear only in a review summary from the first wait.

**Pre-PR check.** Run the summary parser on recent real reviews. Confirm it returns unlinked findings and nothing for fully linked reviews.

## 2026-12-30 · Fingerprint changes when a new file is staged · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/174#discussion_r5101772506)

**Verdict — Valid.** Staging an unchanged new file in a scratch clone changed the fingerprint and would report a false change.

**Resolution.** Hash file contents instead of a diff.

**Pre-PR check.** Compare fingerprints before and after staging both an edited and a new file.

## 2026-12-30 · Code changing during review · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/174#discussion_r5101772470)

**Verdict — Valid.** The pre-push check did not compare the code again after the review, so a commit made meanwhile could be pushed unreviewed.

**Resolution.** Compare the fingerprint before returning and block if it differs.

**Pre-PR check.** When a check spans a long wait, confirm it still describes the current code.

## 2026-12-30 · Merge conflicts reported by the PR wait · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/174#discussion_r5101772485)

**Verdict — Valid.** The wait can report conflicts with passing CI and no comments, which the cycle did not cover.

**Resolution.** Merge main into the branch and repeat the pre-push check.

**Pre-PR check.** Match every result a script can return to a step in the workflow.

## 2026-12-30 · Partly staged files in the commit check · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/174#discussion_r5101772465)

**Verdict — Valid, accepted without change.** The commit check reads the working tree, so it can pass content that differs from the index. The script lists partly staged files.

**Resolution.** No change. The cycle stages after checking, and the pre-push check tests the committed code.

**Pre-PR check.** Confirm the pre-push check runs with no uncommitted work.

## 2026-12-30 · Deleted scripts in the commit check · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/174#discussion_r5101772498)

**Verdict — Valid, accepted without change.** Deleting only an .mjs file skips the related tests. Type checking still covers deleted Vue and TypeScript files.

**Resolution.** No change. The pre-push check runs the full suite.

**Pre-PR check.** Confirm the pre-push check runs every test.

## 2026-12-30 · Out-of-date main when drafting PR text · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/174#discussion_r5101772477)

**Verdict — Valid, accepted without change.** A stale local origin/main matters only if the branch already contains newer commits from main, which normally arrive with a fetch.

**Resolution.** No change. The pre-push check fetches main before the text is written.

**Pre-PR check.** Compare the drafted text with the files listed in the PR.

## 2026-12-30 · Overlapping browser addresses · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/170#discussion_r5098277842)

**Verdict — Valid.** Resolving the editor URL for note ID decks by path returns deck ID edit. Named navigation still opens the editor.

**Resolution.** Defer the browser bookmark and reload case to BUG-11. The installed Library link uses the named destination.

**Pre-PR check.** Round-trip both named destinations through their URL strings and assert distinct records.

## 2026-12-30 · Add note bookmark changes · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/170#discussion_r5098277838)

**Verdict — Valid.** Add note reads fromDeck once. Switching between Add bookmarks in the same tab can retain the first destination.

**Resolution.** Defer this browser-only navigation case to BUG-12. In-app entry from a deck mounts a fresh form.

**Pre-PR check.** Open Travel then Default bookmarks in one tab. Check selection, Cancel, dirty drafts and pending saves.

## 2026-12-30 · Deck cost terminology · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/170#discussion_r5098277834)

**Verdict — Valid.** The revised cost paragraph left cards and related glossary terms unmarked.

**Resolution.** Link the first prose uses and emphasise those terms in the cost paragraph.

**Follow-up on [#178](https://github.com/gravitas-tauri/eidetic-pedantry/pull/178#discussion_r5108063199).** CodeRabbit correctly identified an unmarked first use of cards and several requirements on one line. Link the Study terms and split the requirements into individual bullets.

**Follow-up on [#180](https://github.com/gravitas-tauri/eidetic-pedantry/pull/180#discussion_r5110357558).** CodeRabbit correctly flagged the missing **deck** link in the demo design. Link the first uses of deck and saved filter.

**Follow-up on [#188](https://github.com/gravitas-tauri/eidetic-pedantry/pull/188#discussion_r5112739383).** CodeRabbit correctly found an unlinked use of lexicon in the sync design. Accepted without change. The meaning is clear without the link, and the [triage guide](triage.md) leaves missing glossary links alone.

**Pre-PR check.** Resolve the glossary anchors and check the counts still refer to notes, cards and decks.

## 2026-12-30 · Review log without corrections · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/170#discussion_r5098277827)

**Verdict — Valid.** Rejected or deferred feedback could leave a tracked log entry uncommitted.

**Resolution.** Include remaining review log entries in a separate commit before the batch push.

**Pre-PR check.** Trace a review containing only deferred findings and keep issue drafts outside the log commit.

## 2026-12-30 · Push CI corrections · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/170#discussion_r5098277815)

**Verdict — Valid.** With no automated review, step 7 could skip the only push and leave CI fixes local.

**Resolution.** Require a push and fresh readiness and CI checks for every corrected revision.

**Pre-PR check.** Trace a failed CI job without an automated reviewer through to a passing remote check.

## 2026-12-30 · Repeat readiness after corrections · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/170#discussion_r5098277806)

**Verdict — Valid.** A second blocked pass supplies no PR wording for step 6.

**Resolution.** Repeat step 5 after each batch, outside the read-only skill.

**Pre-PR check.** Trace two blocked passes followed by a successful pass and check that only the last supplies wording.

## 2026-12-30 · Issue branch prefixes · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/170#discussion_r5098277802)

**Verdict — Valid.** The issue table used feature/ and bugfix/ while the branching guide requires feat/ and fix/.

**Resolution.** Match the use case, foundation and bug rows to the guide.

**Pre-PR check.** Compare every issue prefix with the allowed list in the branching guide.

## 2026-12-30 · Stale preference after saving · CodeRabbit Minor

**Verdict — Valid.** Saving Dark preserved a concurrent change to 20 cards and 1 minimum new in storage, but the row and next dialog still showed 10 and 5. Saving limits could likewise leave an old theme active.

**Resolution.** Read both settings after a successful write. Keep the save confirmation if the read fails and offer a read-only retry.

**Pre-PR check.** Run `npm test -- tests/settings-page.test.ts`. Check the other preference in its row and editor after concurrent changes in both directions. Reject the refresh, retry and verify exactly one write.

## 2026-12-26 · Spec promises unsaved changes persist · Greptile P2

**Verdict — Valid.** Editing a session limit does not save it immediately. `StartSession.vue` saves both settings through
“Save session defaults” or when starting a session with cards.

**Resolution.** Describe those save actions in the study-session behaviour specification instead of promising immediate
saving.

**Pre-PR check.** Compare the specification with both save paths in `StartSession.vue`, including the non-empty condition.

## 2026-12-25 · Production order documented backwards · Greptile P2

**Verdict — Valid.** The production prompt is the meaning, and the flex order puts it below the target answer despite the DOM-order test and the specification saying otherwise.

**Resolution.** Specify the answer above the prompt for both directions and align DOM and visual order. The learner's clarified hierarchy makes both main texts prominent and places grammatical cues and context beneath them.

**Pre-PR check.** Verify rendered order and prominence for recognition, production and grammatical cards on desktop and mobile, including answer focus and no review on reveal.

## 2026-12-25 · Repeated taps bypass layout · Greptile P2

**Verdict — Valid test gap.** `tests/start-session.test.ts` clicks the card article again after reveal and checks for no review events. That targets the article directly rather than the same screen coordinates, so it cannot detect a grade button moving under the second tap. This does not establish that the current layout is broken.

**Resolution.** Add a browser test that clicks the same coordinates twice, including on a long gender prompt, and verifies that no review was saved. A subsequent Greptile P1 finding identified that the initial browser test clicked the non-interactive card and never revealed the answer; use the reveal button's coordinates instead.

**Pre-PR check.** Run the browser test against the rendered Study layout and verify both repeated-tap cases leave review history unchanged.

## 2026-12-25 · Number disagreements bypass confirmation · Greptile P1

**Verdict — Valid.** At `374ff3a`, lookup matched `haus` to `Haus`, but the warning compared the strings literally. A plural hint allowed automatic linking despite the recorded plural `Häuser`.

**Resolution.** Apply lookup normalisation to the cleaned input, lemma and every recorded plural in the shared grammar warning. Keep candidates available for manual selection.

**Pre-PR check.** Run `tests/note-import-mapping.test.ts` and `tests/resolve-grammar.test.ts`. Check that plural `haus` requires confirmation, plural `hauser` links and singular `ZUGE` warns for `Züge`.

## 2026-12-25 · Vocabulary splitter lacks its input · Greptile P2

**Verdict — Valid at `cc25775`, resolved at `374ff3a`.** The splitter reads a fixed path and its only positional argument selects the output directory. The earlier tree omitted the source file.

**Resolution.** Commit `374ff3a` includes `data/de-en/de-500-worten.txt`. The usage comment describes the numbered text format. Running the committed script and source in isolation produced 500 entries across 14 files.

**Pre-PR check.** Export the script and vocabulary directory from the proposed commit with `git archive`. Run `node scripts/split-de-500.mjs out` in the export and compare the generated adjective, noun and verb CSVs byte for byte with the tracked files.

## 2026-12-25 · Duplicate filter notice stays hidden · Greptile P2 on #134

**Verdict — Valid.** At `7cee962`, a second window saving equivalent criteria caused Study to reuse its filter name. The status message was restricted to Saved filters, so the reason was missing during Study, on the summary and at home.

**Resolution.** Show the notice where the save succeeds and clear it when starting another session.

**Pre-PR check.** Run the concurrent save cases in `tests/start-session.test.ts`. Check all three screens announce the existing name and retain one filter.

## 2026-12-25 · Refresh hides studied plural cards · Greptile P1 on #134

**Verdict — Valid.** At `7cee962`, removing `forms.pl` from `travail` made `canGenerate` reject the linked note `travaux`. Preview returned no cards even though the graded plural retained its answers and active link.

**Resolution.** Apply the generation check only to missing cards. Keep supported stored cards available for the active link in Preview and Study.

**Pre-PR check.** Run the studied plural regression in `tests/form-cards.test.ts`. Verify the same answers and schedule survive refresh, no missing gender card is proposed and starting writes no events.

## 2026-12-24 · Pronunciation remains a written answer · Greptile P1 on #137

**Verdict — Valid.** At `6f15285`, French `po.json` lists both `peux` and `pø` for `pouvoir` under `ind.pres.1.sg`. The transcription has no slashes and the character filter misses `ø`.

**Resolution.** Match bare alternatives against explicit spelling and pronunciation pairs in the same verb record. The offline test for `pouvoir` reproduces the error. The regenerated publication keeps only `peux` for this feature.

**Pre-PR check.** Verify that only `peux` survives for this feature and genuine written alternatives retain their order. Inspect alternatives independently of the filter's character list.

## 2026-12-24 · French adjective questions disappear · Greptile P1 on #53

**Verdict — Valid.** Selecting Dative in a mixed session excluded French `f.sg`, `m.pl` and `f.pl` because the selector read gender and number as German strength and case.

**Resolution.** Check the source deck’s language pack for each dimension before applying the corresponding agreement restriction in Preview and Study.

**Pre-PR check.** Run `npm test -- tests/study-filters.test.ts`. Verify that case alone, strength alone and both together restrict German agreement while keeping all three French forms.

## 2026-12-24 · Filtered cache blocks later builds · Greptile P2 on PR #156

**Verdict — Valid.** In PR #156, `scripts/filter-wikextract.mjs` renames any non-empty language extract after streaming. One unreadable French record among 100 lines passes the full-dump limit but fails the updater’s subset check when only two records are French. The automatic build reads that cache first and stops.

**Outstanding action.** BUG-09 tracks applying the updater’s subset checks before replacing the cache and preserving any usable extract.

**Pre-PR check.** Run `npm test -- tests/lexicon-update.test.ts`. Exercise the standalone filter followed by an automatic build with and without a prior cache. Verify rejection at 50% unreadable and successful reuse at exactly 1%.

## 2026-12-24 · Missing questions go unreported · Greptile P2 on #53

**Verdict — Valid.** With only a note tag selected, existing cards matched all types but the preview checked no missing types. Two regression tests reproduced the omission.

**Resolution.** Commit `a59079c` aligned unrestricted type matching and added regression coverage. On repeat review, the finding is obsolete. Commit `b3e58c5` removed `matchStudy`, `selectExisting` and their tests. The current `selectPractice` retains matching notes without cards and returns existing questions only. Previewing questions that can be generated belongs to #134.

**Pre-PR check.** Run `npm test -- tests/study-filters.test.ts` to verify that matching tagged notes survive an empty card list. For #134, test a tag-only selection with no cards and verify recognition and production appear as creatable without writing either card during preview.

## 2026-12-23 · Study grammar lacks test coverage · Greptile P2 on #141

**Verdict — Valid.** The Study test setup supplies memory storage without a linking service. Existing editor tests could pass if Study stopped loading the saved lexeme.

**Resolution.** Exercise the revealed card with offline browser services and a linked note. Check inherited grammar, clearing an override, hidden link actions, answer focus and preservation of the reviewed card’s schedule and history.

**Pre-PR check.** Run `npm test -- tests/start-session.test.ts` and confirm that the new test fails if the link section is unmounted during Study.

## 2026-12-23 · Linked grammar and documentation · WebStorm warnings on #141

**Verdict — Valid.** The lexicon index exports `Lexeme`. The editor uses double negation on a nullable baseline. The plan links to the old location of the archived UC-44 draft. Two anchor warnings identify the same obsolete link to the “Note grammar” heading.

**Resolution.** Import the type from the lexicon index. Check the baseline against null explicitly to keep the dirty flag boolean. Link to published issue #149 and use the current `#note-grammar` anchor.

**Pre-PR check.** Verify the issue mapping and heading. Run `npm run build`, `npm run lint` and the grammar and note editor tests, including discard protection.

## 2026-12-23 · Deck changes lack page tests · Review P2 on #38

**Verdict — Valid.** The Add page test covers initial defaults, not selection changes or stale-default recovery.

**Resolution.** Exercise switching between decks with different defaults and a stale save that preserves the draft and choices for deliberate retry.

**Pre-PR check.** Run `npm test -- tests/capture-page.test.ts` and check the saved card types and absence of writes on the stale attempt.

## 2026-12-23 · Card defaults layout · User feedback on #38

**Verdict — Valid.** The screenshot shows oversized checkboxes separated from their labels; the card-type controls inherit full-width text-input and grid-label styles.

**Resolution.** Use compact aligned checkbox rows with a full-height label for deck defaults and the same choices in Add and Edit.

**Pre-PR check.** Check the three forms on desktop and mobile, including keyboard focus and checkbox activation; run the deck, capture and note-edit page tests.

## 2026-12-23 · Starting form interrupts noun · User feedback on #40

**Verdict — Valid.** The nominative cell displays “die Starting form: Umgebung”, inserting the label between the article and noun.

**Resolution.** Place a subtle marker after the lemma, with a visible and accessible explanation that it is the starting form rather than a generated answer.

**Pre-PR check.** Run `npm test -- tests/inflected-forms-table.test.ts` and check the marker and its explanation with a screen reader and on mobile.

## 2026-12-23 · Preterite summaries compared across persons · Greptile P1 on #145

**Verdict — Valid; fixed.** The extractor compared the singular summary with every preterite slot. A normal second-person form such as *stolziertest* rejected *stolzierte* and prevented filling the first- and third-person singular.

**Resolution.** Compare the summary only with the slots it can supply, while still rejecting contradictory first- or third-person evidence.

**Pre-PR check.** Add a partial second-person table alongside a valid summary and assert both supplied singular slots; retain a contradictory third-person case. Run `npm test -- tests/german.test.ts`.

## 2026-12-23 · Preterite alternatives depend on source order · Greptile P1 on #145

**Verdict — Valid; fixed.** The [extractor](../../src/core/grammar/de/wiktextract.ts) filled an empty slot with the first bare summary form and skipped the next.

**Resolution.** Apply the complete summary after reading explicit forms, without replacing contradictory table entries.

**Pre-PR check.** Test *buk* and *backte* as bare singular forms in both orders, asserting both singular slots contain both alternatives. Run `npm test -- tests/german.test.ts`.

## 2026-12-23 · Unchanged builds hide skipped records · Greptile P2

**Verdict — Valid.** The [updater](../../scripts/lexicon-update.ts) returned on a matching content hash before reporting unreadable lines and unmapped forms.

**Evidence.** The [regression test](../../tests/lexicon-update.test.ts) rebuilt an unchanged German entry with an unsupported locative form and one malformed line in 100. The previous output omitted both warnings.

**Resolution.** Report both warnings before the unchanged-content check, as specified by [R7](../specs/publishing-lexicons/behaviour.md#r7--changes-and-coverage).

**Pre-PR check.** Introduce source warnings without changing the generated data. Verify the warnings, the unchanged result and the contents and paths of all published files.

## 2026-12-23 · German answers repeat pronouns · Greptile P1 on #24

**Verdict — Valid.** The shipped *sputen* entry records both *spute mich* and *mich spute*, plus *sich gesputet*. With accusative evidence, inserting the pronoun unconditionally duplicates it and accepts subordinate word order.

**Resolution.** Read case evidence from recorded finite forms. Keep the main-clause pronoun once, exclude pronoun-first variants and strip leading *sich* from the participle before composing the perfect.

**Pre-PR check.** Run `npm test -- tests/inflectedForms.test.ts`. Check the exact accepted answers for the shipped paradigm and a selection with only subordinate word order.

## 2026-12-23 · Void function return value is used · WebStorm warning on #24

**Verdict — False positive.** The helper in `tests/inflectedForms.test.ts` throws or returns an array. The adjective test used that array's `slice(1)` result.

**Resolution.** Declare the helper's return type and assert all three agreement selections explicitly.

**Pre-PR check.** Run `npm test -- tests/inflectedForms.test.ts` and check the adjective assertion in WebStorm.

## 2026-12-22 · German answers omit required pronouns · Greptile P1 on #24

**Verdict — Valid.** The German builder merges sense tags. Both *erholen* and *machen* carry `reflexive`, but only *machen* has a plain use in the source. Reading the bare paradigm for *erholen* yields incomplete answers in all three tenses.

**Resolution.** Extract mixed use and obligatory reflexive use from German senses. Retain the case from tags or a matching example. Withhold ambiguous answers until better evidence is available. Include the pronoun after the finite verb and before the participle. Keep plain questions for verbs with a documented plain use.

**Pre-PR check.** Run `npm test -- tests/inflectedForms.test.ts`. Check *erholen* with extracted usage across all persons and tenses and retain the plain *machen* assertions.

## 2026-12-22 · French answers repeat the pronoun · Greptile P1 on #24

**Verdict — Valid.** The shipped *souvenir*, *repentir* and *fier* entries carry `reflexive` without `reflexive-only`. Their present forms already include the pronoun. Checking the tag alone turns *me souviens* into *me me souviens*. The previous *fier* assertion inspected the first plain result.

**Resolution.** Recognise tagged and elided reflexive infinitives during extraction. Check each recorded answer for the expected full or elided pronoun before adding it. Preserve the recorded spelling.

**Pre-PR check.** Run `npm test -- tests/inflectedForms.test.ts`. Select the reflexive present explicitly for all six persons of *souvenir* and *repentir*, and check plain and already elided inputs.

## 2026-12-22 · Ticket references in current specs · User feedback on #24

**Verdict — Valid.** Maintaining issue lists can change a spec without changing its behaviour. The issue and PR guides did not require links to governing specs.

**Resolution.** Require links from issues and PRs. Remove ticket references from spec files when they otherwise need editing. Retain the reasons for decisions and the planned or current status.

**Pre-PR check.** Verify that the PR links to governing specs, including unchanged ones, and that no spec changed solely for ticket bookkeeping.

## 2026-12-22 · Ambiguous forms terminology · User question on #24

**Verdict — Valid for standalone wording.** The glossary prefers “inflected forms” in specs, issues and screens. It permits contextual shorthand by example. The pack method `inflectedForms` returns prompts and accepted answers as well as gaps, while `Lexeme.forms` stores spellings.

**Resolution.** Use `generateInflectedForms` and `InflectedForm` terminology for the generator, types, files and tests. Retain `Lexeme.forms` for saved data compatibility.

**Pre-PR check.** Compare the generator examples in the spec with the glossary’s “Generate forms” row and the return type in `src/core/grammar/inflectedForms.ts`.

## 2026-12-22 · Filtered deletion lacks test coverage · Greptile P2 on #36

**Verdict — Valid.** The filter test clears the search before any deletion. Existing deletion tests show every note, so the full list and visible rows have identical indexes.

**Resolution.** Hide a leading note and leave two matches after the first match disappears. Check focus on the next visible Edit after deletion and after a conflicting edit removes the match on reload. Check focus on the count after deleting the only match.

**Pre-PR check.** Run `npm test -- tests/note-list-page.test.ts`. Using the full list index in either deletion path should focus the wrong surviving row and fail its test.

## 2026-12-22 · Deck retry lacks page tests · Greptile P2 on #35

**Verdict — Valid.** The service test rejects missing destinations, but the page test only saves to available decks. Neither checks the selection or draft after deletion.

**Resolution.** Delete the selected deck through storage while Add or Edit is open. Check that the page removes the stale choice, restores Default on Add or the original deck on Edit, and keeps the draft for a retry in another deck.

**Pre-PR check.** Run `npm test -- tests/note-edit-page.test.ts`. Check that the failed save appends nothing and retry saves the content and tags once.

## 2026-12-22 · Moving a note hides Study · Greptile P1 on #35

**Verdict — Valid.** The editor can see a deck created after Study started. Saving replaces the session note but leaves its destination missing from the deck map, so the current card cannot resolve its sides.

**Resolution.** Pass the destination from the editor with the saved note and update both session maps before returning to the card.

**Pre-PR check.** Run `npm test -- tests/start-session.test.ts`. Create a matching deck after revealing a card, move the note, check answer focus, grade it and reveal the queued sibling.

## 2026-12-22 · Forecast dates · Greptile P2 on #58

**Forecast dates keep the old time zone**

**Verdict — Valid.** CI in UTC failed the clock-change test for the same reason. The date formatter kept the zone in which the app loaded, while day boundaries used the current one. Counts were right but could appear under the previous date. The test passed locally because the development machine's zone hid the fault.

**Resolution.** Create the formatter on each read. Add a test that moves the device to UTC+14, where a formatter kept from any zone further west gives the wrong date.

**Pre-PR check.** For code that uses local dates, run its tests in UTC as well as the local zone, such as `TZ=UTC npm test -- tests/stats.test.ts`. Avoid keeping `Intl.DateTimeFormat` instances at module level.

## 2026-12-22 · Restore saved lexemes · Greptile P2 on #101

**Verdict — Valid.** The storage test checks the plan without opening Restore backup. It cannot detect a missing preview, action or success count.

**Resolution.** Select a backup containing only a saved lexeme in the page test. Check focus, the count and the enabled restore button, then confirm and verify the saved copy and success message.

**Pre-PR check.** Run `npm test -- tests/restore-page.test.ts` and verify that the page offers “Restore 1 saved lexeme” with zero events and settings to add.

## 2026-12-22 · Deck recovery · Codex review of #108

**Restore bypasses deck naming rules**

**Verdict — Valid.** Three regression cases reproduced acceptance of a blank name, a different deck named “ DEFAULT ” before Default exists, and a rename of Default.

**Resolution.** Validate live deck names after replay in preview and during the transactional recheck. Identify the visible change in the report without disclosing the deck name. Deleted decks still release their names.

**Pre-PR check.** Run `npm test -- tests/deck-restore.test.ts`. Verify all three invalid names fail without writes and a replacement can reuse a retired name.

## 2026-12-22 · Restore preview · Greptile P2 on #91

**Setting additions are hidden**

**Verdict — Valid.** The regression showed four events and one history record but omitted the one setting to add. The event count took precedence on the confirmation button.

**Resolution.** Always show setting additions. Keep the device retention count conditional because merging history can change existing values.

**Pre-PR check.** Run `npm test -- tests/restore-page.test.ts` and verify that a mixed backup shows all three counts before confirmation.

## 2026-12-22 · Settings history · Codex review of #91

**Verdict — Three valid findings.** Targeted tests reproduced all three failures before the fixes.

- Migration assigned a random ID to a plain setting. Restoring the original file after a later edit prompted again. Use the same stable identity for both sources.
- Three branches with two matching values presented three options. Group by canonical value, keep the latest representative and include every parent in the decision.
- Restoring a dark theme left the document light. Refresh the theme after commit and handle read errors independently.

**Pre-PR check.** Run `npm test -- tests/settings-history.test.ts tests/restore-page.test.ts`. Verify an old file adds nothing after migration, three branches offer two choices and the restored theme applies without reloading.

## 2026-12-21 · German language pack · Greptile P1

**Merging adjectives loses forms**

**Verdict — Valid.** Compacting a complete adjective table before merging a second entry with the same ID removes regular forms from the input to the merge. An explicit variant then overrides the generated form during expansion. This violates the [merged entries rule](../specs/publishing-lexicons/behaviour.md#r2--lexeme-identity-and-forms).

**Evidence.** The regression test failed before the fix. A complete table for *groß* followed by a partial entry for *grosser* returned only *grosser* for the strong nominative masculine singular. The full dump comparison had passed because it did not exercise this combination.

**Resolution.** Merge full entries first. Apply the language pack’s optional compaction step to the merged lexeme.

**Pre-PR check.** For any compact representation, combine a complete record and a partial exception with the same ID in both orders. Expand the result and verify that both values survive in first-seen order. [German regression test](../../tests/german.test.ts) covers *großer* and *grosser*.

## 2026-12-21 · German language pack · Greptile P2

**Dropped forms go unreported**

**Verdict — Valid.** German extraction returned an empty list of unmapped forms even when it could not assign a feature key. That prevented the updater from [reporting gaps in the mapping](../specs/publishing-lexicons/implementation.md).

**Evidence.** Before the fix the updater emitted no warning for a fixture with four unsupported forms. The German extract dated 2026-10-01 produced 123,521 unmapped occurrences after the fix. This counts source occurrences, including repeated predicative forms, rather than distinct missing words.

**Resolution.** Report each unsupported form by part of speech and sorted tags. Exclude metadata, deliberately skipped variants, compound constructions and forms marked archaic, obsolete or nonstandard. The generated German files remained byte-identical.

**Pre-PR check.** Run a mixed fixture through the updater. Include supported forms, unsupported forms with reordered tags and deliberate omissions. Assert the warning total and grouped counts as well as the published output. See the [updater regression test](../../tests/lexicon-update.test.ts).

## 2026-12-22 · [UC-35 Change settings](../specs/changing-settings/behaviour.md#set-my-preferences) · Greptile P2

**Unfinished saves have no warning**

**Verdict — Valid.** The Settings route guard covers in-app navigation. Closing the tab or reloading bypasses it and can interrupt a pending write.

**Evidence.** Before the fix, all three [Settings regression cases](../../tests/settings-page.test.ts) allowed a cancelable unload event while the write was pending. [Deck management](../../src/modules/decks/DeckPage.vue) already requests a browser warning for pending writes.

**Resolution.** [Settings](../../src/app/SettingsPage.vue) requests a browser warning only during the write. The listener is removed as soon as the write settles or the page unmounts. The browser decides whether to show the warning.

**Pre-PR check.** Hold a write open and check both route navigation and a cancelable unload event. Verify that an unsaved draft and each completed outcome allow leaving.

## 2026-12-23 · German proscribed and summary extraction · Greptile P1/P2 on #120

**Verdict — Six valid findings.** The PR introduced six order-sensitive or incomplete German extraction cases.

- A banned spelling could return after a later merge or through a bare past form that had no person tag.
- A conflicting principal-part summary could fill unrelated preterite slots.
- Summary text could become a single spelling, including alternatives or conflicting templates.
- Impersonal prompts supplied `es` while practice answers repeated it.
- Predicative adjective detection treated the predicative spelling itself as independently known and hid unfamiliar variants.

**Resolution.** Preserve proscribed markers through every merge and remove them only during publication; resolve bare past bans against merged table features and summaries; reject conflicting or ambiguous principal parts; preserve separate alternatives only when unambiguous; strip a leading `es` from impersonal practice answers; and derive adjective knowledge only from the lemma, independent comparative or superlative forms and stems from complete degree tables.

**Follow-up on #145.** Bare past bans persist across records and repeated merges while preserving other grammatical numbers and tenses. Predicative comparative and superlative spellings require independent evidence; a predicative entry cannot establish itself. The GitHub threads have not been resolved.

**Pre-PR check.** Run `npm test -- tests/german.test.ts tests/lexicon-update.test.ts tests/inflectedForms.test.ts`. Merge banned forms in every order and through a third record, reject conflicting and whitespace-containing summaries, verify bare past bans, exact impersonal answers and warning-visible adjective variants.
## 2026-12-29 · Singular Gender questions · CodeRabbit Minor

**Verdict — Valid.** The IDLE wording could suppress the Gender question required by the Study example for *Lehrer*.

**Resolution.** Separate vocabulary number from singular Gender practice. The agreed vocabulary default is singular even for shared spellings.

**Pre-PR check.** Compare *Lehrer*, *die Lehrer* and *Haus* in preview and study. Gender always tests the singular without a number cue. Check that Plural shows *der Lehrer* and reveals *die Lehrer*.

## 2026-12-31 · Keep session feedback below the actions · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/178#discussion_r5108063210)

**Verdict — Valid.** The four-column footer squeezed the saving status and grade errors into individual cells. Place both messages below the grid.

**Pre-PR check.** Fail a grade and check that the alert follows the footer and retry keeps the answer.

## 2026-12-31 · Close objective dialogs on departure · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/178#discussion_r5108063220)

**Verdict — Valid.** The retained objective could apply a picker draft after leaving its page. Close the dialog and discard unconfirmed choices on navigation.

**Pre-PR check.** Leave a deck picker with an unconfirmed checkbox. Return and verify the applied selection is unchanged.

## 2026-12-31 · Clear the session on every Study route change · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/178#discussion_r5108063231)

**Verdict — Valid.** Study and Suspended cards share a screen mode. Returning to Suspended cards through system Back after Repeat could hide both pages. Watch the route name to discard the queue.

**Pre-PR check.** Open Suspended cards, follow the header link to Study, repeat a session and return to Suspended cards. Check the title and visible content.

## 2026-12-31 · Clear editor mode with the queue · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/178#discussion_r5108063241)

**Verdict — Valid.** A departed session could retain Edit note in the header and reopen the editor on Repeat. Reset the editor flag with the queue after the navigation guard allows departure.

**Pre-PR check.** Leave an unchanged session edit, return to Study and repeat. Check the prompt and the session title.

## 2026-12-31 · Prevent a held key from flipping twice · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/179#discussion_r5108880760)

**Verdict — Valid.** Holding Enter on the answer moved focus to Reveal answer, where key repeat flipped the card again. Suppress repeated activation on both faces.

**Pre-PR check.** Hold Enter on the answer through the focus change. The prompt stays visible until a fresh activation.

## 2026-12-31 · Demo acceptance coverage · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/180#discussion_r5110357553)

**Verdict — Valid.** The fixture tests check the description and explicit word type, but a reviewer following the examples could miss both. Include the expected description and selection in R2.

**Pre-PR check.** Match each sample outcome to an observable acceptance example.

## 2026-12-31 · Grammar card persistence · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/180#discussion_r5110357563)

**Verdict — Valid.** The generation design described persistence as undecided even though Study creates missing cards and the model stores their forms. Document identity, creation and rendering.

**Pre-PR check.** Trace a generated question from selection through storage and display before marking the design current.

## 2026-12-31 · Accessibility faults rated as formatting · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/182#discussion_r5110692726)

**Verdict — Valid.** The triage guide rated all formatting as minor unless it misled someone, so a contrast failure could be ignored.

**Resolution.** Limit the rule to cosmetic formatting and rate anything hard to read or use at least moderate.

**Pre-PR check.** Rate a text contrast failure with the triage guide and confirm it is not ignored as minor.

## 2026-12-31 · Review rounds without changes · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/182)

**Verdict — Valid.** An unrelated CI failure that passes on rerun leaves nothing to commit. The commit check reports attention on a clean tree, which could stop the cycle.

**Resolution.** Skip the commit and push when nothing changed.

**Pre-PR check.** Trace a review round that produces neither fixes nor log entries.

## 2026-12-31 · Drive planning · [CodeRabbit review](https://github.com/gravitas-tauri/eidetic-pedantry/pull/184)

- [Experiment history](https://github.com/gravitas-tauri/eidetic-pedantry/pull/184#discussion_r5111612400) — Valid. Keep observed outcomes in the experiment record and describe the constraints in the spec.
- [Concurrent note edits](https://github.com/gravitas-tauri/eidetic-pedantry/pull/184#discussion_r5111612408) — Valid. Replay replaces a complete note. R3 and example 32 block incompatible snapshots before either write.
- [Empty exchange](https://github.com/gravitas-tauri/eidetic-pedantry/pull/184#discussion_r5111612417) — Valid. Require readback only for a publication and retain the final checks for empty and unchanged exchanges.
- Summary on submodule access — Valid. Use the verified public HTTPS URL so recursive checkouts work without GitHub SSH credentials.
- Summary on deployment — Valid. The main branch push triggers Pages. The cycle does not verify the deployment.

**Pre-PR check.** Trace divergent edits and an empty exchange through confirmation. Compare deployment wording with the workflow and check public submodule access over HTTPS.

## 2026-12-31 · Combining version 1 edits in stages · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/187#discussion_r5111887840)

**Verdict — Valid, accepted without change.** Ancestry of version 1 edits is inferred from which histories hold them. A merged copy loses that evidence, so combining in stages can accept a hidden edit that a direct combination reports. Reproduced with the example given.

**Resolution.** Rated contrived and moderate. It needs independent version 1 edits already merged by a restore, two identical edits and a particular order of exchanges. The restore had already hidden the edit, which stays in history. Version 2 edits cite their parents and are unaffected.

**Pre-PR check.** When changing the ancestry rule, compare staged and direct combinations of the same histories.

## 2026-12-31 · Merging settings histories the app never writes · [CodeRabbit review](https://github.com/gravitas-tauri/eidetic-pedantry/pull/189)

- [Incomplete default records](https://github.com/gravitas-tauri/eidetic-pedantry/pull/189#discussion_r5112848380) — Valid, accepted without change. Reproduced with a history holding only theme records. Planning its result again adds three records and can ask an unnecessary question. The app writes default records for every setting together, so only a foreign or hand-edited copy has this shape. No choice is lost.
- [Unreadable preferences alongside a conflict](https://github.com/gravitas-tauri/eidetic-pedantry/pull/189#discussion_r5112848386) — Valid, accepted without change. Reproduced with unreadable preferences and two unresolved theme edits. The problem appears as an exception after answering instead of a report beforehand. The app resolves conflicts before saving them, so its own copies cannot hold both. Nothing is written.

Both rated contrived and moderate.

**Pre-PR check.** When changing how settings histories are written, confirm that every setting still gets a default record and that no saved history holds an unresolved conflict. Otherwise revisit both cases.

## 2027-01-01 · Sync after a local repair · [CodeRabbit review](https://github.com/gravitas-tauri/eidetic-pedantry/pull/197)

- Summary on checking the final capture for a repair — Valid. Restoring a local copy can bring back damaged records. Encoding them threw before the commit could report the repair. Check the block before encoding.
- [Glossary emphasis](https://github.com/gravitas-tauri/eidetic-pedantry/pull/197#discussion_r5116726557) — Valid, accepted without change. The first mention links to the section on the sync block, which links to the glossary. Rated minor.

**Pre-PR check.** When a guard looks redundant, try it with data that the steps before the next guard cannot process.

## 2027-01-01 · Google access · [CodeRabbit review](https://github.com/gravitas-tauri/eidetic-pedantry/pull/198)

- [Earlier access lost to a different account](https://github.com/gravitas-tauri/eidetic-pedantry/pull/198#discussion_r5116803116) — Valid, accepted without change. Choosing another account while access is still valid replaces that access before the binding refuses the new account. Reconnect is offered only once access is missing, so there is normally nothing to lose. The connection is unchanged and reconnecting recovers. Rated contrived and moderate.
- Summary on expiry during verification — Valid, accepted without change. Verification stops after 20 seconds and Google's tokens last about an hour. An expired token is never released. Rated contrived and minor.

**Pre-PR check.** If a control can request access while it is still valid, keep the earlier access until the new account is accepted.

## 2027-01-01 · Sync timing · [CodeRabbit review](https://github.com/gravitas-tauri/eidetic-pedantry/pull/201)

- [Conflict pause lost after a busy or unavailable recheck](https://github.com/gravitas-tauri/eidetic-pedantry/pull/201#discussion_r5117060269) — Valid, accepted without change. The next local change can start one extra check, which finds the same conflict, writes nothing and pauses again. Rated contrived and minor.
- [Timers left after a busy or failed attempt](https://github.com/gravitas-tauri/eidetic-pedantry/pull/201#discussion_r5117060277) — Rejected. The timer belongs to a change saved during that attempt. R4 sends each change after 30 quiet seconds, so cancelling it would leave the change waiting for an unrelated trigger.
- [Follow-up for a review saved after the last trigger](https://github.com/gravitas-tauri/eidetic-pedantry/pull/201#discussion_r5117060281) — Valid, accepted without change. The review must be saved in the moment between confirmation and its result. The cost is one extra exchange. Rated contrived and minor.
- Summary on clock rollback — Valid, accepted without change. The clock must move backwards in that same moment. The change stays saved and travels with the next exchange. Rated contrived and moderate.

**Pre-PR check.** When changing how pending changes are cleared, trace a change saved between the exchange's last commit and its result.

## 2027-01-01 · Sync test configuration · [CodeRabbit review](https://github.com/gravitas-tauri/eidetic-pedantry/pull/202)

- [Offline edits in the device checks](https://github.com/gravitas-tauri/eidetic-pedantry/pull/202#discussion_r5117171769) — Valid, fixed. Edits to the same note on both devices conflict, so the expected result was wrong for them. The checks now cover different notes and the same note separately. The conflict comes near the end, because it blocks that device until it is cleared.
- [Glossary markup in the PWA spec](https://github.com/gravitas-tauri/eidetic-pedantry/pull/202#discussion_r5117171776) — Valid, accepted without change. The sentence is clear without it. Rated minor.
- Summary on a saved-filter write still pending at the end of a session — Valid, accepted without change. The person must start and end a session without a review before one local write commits. The filter stays saved and is sent after 30 quiet seconds. Rated contrived and minor.

**Pre-PR check.** When writing a manual sync check, say whether the devices change the same note, and check the expected result against the conflict rules.

## 2027-01-01 · Sync connection controls · [CodeRabbit review](https://github.com/gravitas-tauri/eidetic-pedantry/pull/203)

- [Screen overview inventory](https://github.com/gravitas-tauri/eidetic-pedantry/pull/203#discussion_r5117300105) — Valid, fixed. The new address was missing from the inventory, so `npm run screen:overview` stopped with an error. The script leaves it out, because the demo app has no Sync dialog.
- [Question returning after another window answers](https://github.com/gravitas-tauri/eidetic-pedantry/pull/203#discussion_r5117300110) — Valid, accepted without change. The other window must answer while this one waits for a Drive listing, and the person must decline here before it arrives. The stored answer stands and the next exchange clears the question. Rated contrived and moderate.
- [Closing the dialog while an answer is saved](https://github.com/gravitas-tauri/eidetic-pedantry/pull/203#discussion_r5117300114) — Valid, accepted without change. The dialog must close within one short local write that then fails. The question stays available from the row. Rated contrived and moderate.

**Pre-PR check.** When adding a route, run `npm run screen:overview`. CI does not run it.

## 2027-01-01 · Sync conflicts · [CodeRabbit review](https://github.com/gravitas-tauri/eidetic-pedantry/pull/205)

- [Save ending before an automatic repeat](https://github.com/gravitas-tauri/eidetic-pedantry/pull/205#discussion_r5117597891) — Valid, fixed. Saving could join a check that then failed and was repeated at once with the answers. The dialog could be closed while that repeat still stored them. Saving now waits for it. Rated plausible and moderate.
- [Unedited text interpreted again](https://github.com/gravitas-tauri/eidetic-pedantry/pull/205#discussion_r5117597898) — Valid, fixed. Saving a version as it was could still turn annotations kept by an import into grammar hints. An unedited version is now sent exactly as stored. An edited one follows the same rules as the note editor.
- [Picked local version replaced](https://github.com/gravitas-tauri/eidetic-pedantry/pull/205#discussion_r5117597897) — Valid, accepted without change. Another window on the same device must edit that note while the form is open. The form then shows the newer text and says that something changed. Rated contrived and moderate.
- [Deck deleted while the form is open](https://github.com/gravitas-tauri/eidetic-pedantry/pull/205#discussion_r5117597901) — Valid, accepted without change. The versions must be in different decks, and the app has no control that moves a note between decks. Stored data is unaffected and the next exchange asks again. Rated contrived and moderate. Add the decks to the basis if notes can be moved.
- [Glossary markup for “meaning”](https://github.com/gravitas-tauri/eidetic-pedantry/pull/205#discussion_r5117597887) — Accepted without change. The sentence is clear without it. Rated minor.

**Pre-PR check.** When an action waits for an exchange, hold a repeat that starts by itself and check that the action is still pending.

## 2027-01-01 · Empty starting deck in the Add note address · [CodeRabbit Minor](https://github.com/gravitas-tauri/eidetic-pedantry/pull/213)

**Verdict — Valid.** The guard compares raw `fromDeck` values, while the page treats an empty value as no starting deck. With a draft open, moving between `#/library/add` and `#/library/add?fromDeck=` asks to discard, then keeps the draft either way.

**Resolution.** Accept without change. The app never produces an empty `fromDeck`, so someone must type it by hand, and nothing is lost. Rated contrived and minor.

**Pre-PR check.** When a guard and a component key depend on the same address value, compare how each treats missing and empty values.

## 2027-01-01 · Dictionary updates while choosing a lexeme · [CodeRabbit review](https://github.com/gravitas-tauri/eidetic-pedantry/pull/217)

- [Matches stored while Save waits](https://github.com/gravitas-tauri/eidetic-pedantry/pull/217#discussion_r5118309232) — Valid, accepted without change. Lookups in one window share a file request, so a background check there cannot finish while the one on Save stays stalled. Another window must store newer matches within the two-second wait, and that wait must time out. Nothing is written and the draft stays on screen. Rated contrived and moderate.
- [Refusal alert cleared by opening inflected forms](https://github.com/gravitas-tauri/eidetic-pedantry/pull/217#discussion_r5118309238) — Rejected. The PR described the alert staying until the next save as a limitation, not a requirement. By then the learner has made another choice, so clearing it loses nothing.
- Glossary markup in the [behaviour](https://github.com/gravitas-tauri/eidetic-pedantry/pull/217#discussion_r5118309225) and [implementation](https://github.com/gravitas-tauri/eidetic-pedantry/pull/217#discussion_r5118309228) specs — Accepted without change. The sentences are clear without it. Rated minor.

**Pre-PR check.** When an action waits before a guarded write, check what can change during the wait and whether the draft survives a refusal.

## 2027-01-01 · Note deletions between devices · [CodeRabbit review](https://github.com/gravitas-tauri/eidetic-pedantry/pull/221)

- [Deletion choice made before the deletion appeared](https://github.com/gravitas-tauri/eidetic-pedantry/pull/221#discussion_r5118826549) — Valid, fixed. Picking a version stored “keep” even without a deletion, so a deletion arriving later was already answered. A choice could also return after its note left the question. Rated plausible and moderate.
- Choice missing for a note whose ID is `constructor` — Valid, fixed by the same change. Such an ID can only come from an edited backup. Rated contrived and moderate.

**Pre-PR check.** When a form keeps answers while its questions change, add, remove and return each question, and check that only an answer to that question survives.

## 2027-01-01 · Names for new decks · [CodeRabbit review](https://github.com/gravitas-tauri/eidetic-pedantry/pull/223)

- [Glossary markup in the deck and restore specs](https://github.com/gravitas-tauri/eidetic-pedantry/pull/223#discussion_r5119070861) — Valid, accepted without change. The sentences are clear without it. Rated minor.

## 2027-01-01 · Deck changes between devices · [CodeRabbit review](https://github.com/gravitas-tauri/eidetic-pedantry/pull/224)

- [Event count of the chosen file](https://github.com/gravitas-tauri/eidetic-pedantry/pull/224#discussion_r5119213906) — Valid, fixed. The preview added the events that separate two Default decks to the file's own count, so a file with one event was said to hold three. Rated plausible and moderate.
- [Conflict form after its deck is separated](https://github.com/gravitas-tauri/eidetic-pedantry/pull/224#discussion_r5119213913) — Valid, fixed. The basis listed only event IDs, so an answer naming the old deck was accepted and then failed, losing the draft. The basis now includes each version's deck. Rated plausible and moderate.
- [Decision that the app never names a deck](https://github.com/gravitas-tauri/eidetic-pedantry/pull/224#discussion_r5119213900) and [restore rule in the scheduling spec](https://github.com/gravitas-tauri/eidetic-pedantry/pull/224#discussion_r5119213902) — Valid, fixed. Both contradicted the new rules.
- [Renaming a separated deck to “Default”](https://github.com/gravitas-tauri/eidetic-pedantry/pull/224#discussion_r5119213909) — Valid, accepted without change. The first Default must be renamed before the other can take its name. The deck then keeps its language name on screen, and any other name works. Rated contrived and minor.
- [Saved filter changed while its deck is separated](https://github.com/gravitas-tauri/eidetic-pedantry/pull/224#discussion_r5119213915) — Valid, accepted without change. Another window must restore an older Default with other languages while the filter screen is open. Nothing is lost and reopening the screen fixes it. Rated contrived and moderate.
- Failures from generated separation events — Valid, accepted without change. Both need a hand-edited history. Nothing is written and the app reports a failure. Rated contrived and minor.

**Pre-PR check.** When combining adds records of its own, check every count, staleness check and spec that assumed only the inputs were combined.
