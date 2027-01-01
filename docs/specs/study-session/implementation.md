# Study sessions: implementation

Status: current. See [behaviour](behaviour.md).

## Start session

- Share the Study page across the [Study routes](../app-navigation/behaviour.md).
- Keep the [**learning objective**](../../glossary.md#learning-objective) draft in memory while resuming [**cards**](../../glossary.md#card).
- Calculate row counts from the read-only preview snapshot.
- Recheck availability at launch.
- Read limits from Settings without writing them at launch.
- Test direct entry, empty rows and returning to Study.

Use a flexible session column with spare space above the action footer. Keep the footer in document flow and retain 44 px touch targets. Compare button positions before and after reveal in the browser. Share the filter save control across the session, summary and home screen.

Keep Repeat as a device-local snapshot separate from [**saved filters**](../../glossary.md#saved-filter). Treat the deck shortcut as presentation only. Compare its criteria as Recognition and Production with the same source decks. Replay [filter events](../event-log/implementation.md#saved-filters) by normalised criteria. Import local selections once after a successful write. Isolate device-local failures from log replay. Keep unreadable data intact and retain a pending Repeat write and its original value in memory. On retry, keep a newer selection written by another window. After a post-generation failure, reload the preview snapshot before enabling retry. Preserve old backups without filters. Test duplicate, rename, collision, deletion, retry and backup round trips. Independent edits producing different criteria survive a merge.

Share a pure plan between preview and start. Index [**existing cards**](../../glossary.md#existing-card) by [identity](../generating-inflected-forms/behaviour.md#r2--what-identifies-a-question). Generate candidates per matching word. Under a single storage transaction recheck history, settings and saved words and append the complete batch. Cost scales with history plus candidate forms. Keep preview read-only. Test repeated starts, stale inputs and aborted writes.

Use the same selection for preview and the fresh start snapshot. Derive the note scope from explicit word types or, when absent, selected grammar objectives and the active lexeme link. The saved lexeme supplies part of speech. When its copy is missing, a stored question for that link still identifies its class. Never infer a link from explicit note grammar. Restrict each grammatical question to its own objective and feature group before ordinary eligibility checks. Consult the note’s source deck language pack before interpreting agreement features as strength and case. Use selectPractice for deck review and learning objectives. Unfiltered counts and statistics read the library directly.

Language packs interpret feature keys and supply safe article formatting. Derive the displayed [prompt](../../glossary.md#prompt) and [answer](../../glossary.md#answer) without rewriting stored questions. Render the revealed answer before the prompt in DOM and visual order, retaining answer focus. Use one formatter for preview and study following the [card layout](../../idle-design-musings.md#prompt-and-answer-formats). Render the word and each target-language cue on separate lines. Prefer structured features and subject. For legacy prompts split all recognised cue separators, preserving unstructured text when parsing is unsafe. Keep the cues on both faces and repeat the prompt below the answer. Combine the subject with the generated verb form using the language pack. Only the German nominative singular article selection can produce a Gender card. Use other article selections for formatting and reference without scheduling them separately. For German noun Declension, exclude both nominatives by structured case before counting, previewing or selecting cards, including stored cards. Preserve their schedules and history. Keep the full generator output for the reference table. For noun declension, format each accepted variant with the article for the requested case and number, avoiding duplicate articles. For vocabulary, respect supplied articles, explicit number hints, distinct plural forms and plural-only entries. Default shared spellings to singular. For Gender, use the linked singular and its definite article independently of vocabulary formatting. Use the objective label without a number cue for Gender and Plural. For Plural, format the singular prompt and each plural answer separately with the language pack’s definite article for that form when available. Retain identical noun spellings and preserve stored answers. Use case-specific articles only to format the complete noun phrase. Use the same grammar conflict check as the Library and note editor before adding an article to note text. Use the [regenerated selection](#grammar-practice). Use a matching saved noun for note expressions and keep the original text when uncertain.

In `RunningSession.vue`, use one native flip button over both faces. Retain the measured height on each flip, including for gender questions. Reserve the review action and grade row on the prompt and disable their controls. Keep grading outside the card, below its retained space, so a repeated tap cannot grade. Move focus without scrolling on reveal. Test reveal, focus, repeated taps and unchanged review history.

Store selected word types as `wordTypes` in the criteria, using `noun`, `verb` and `adj`. Omit the key when none are selected, and treat an absent or empty value as no restriction. Existing [**saved filters**](../../glossary.md#saved-filter) then keep their identity. See the [event record](../event-log/implementation.md#saved-filters).

## Card languages

Resolve each card through the note and deck maps in the session snapshot, using two ID lookups per card. Core presentation logic returns a typed failure for missing references or an invalid pair. For [both directions](behaviour.md#card-languages), return text and language codes together, keep the target code for grammar and set each side’s `lang` attribute independently. Keep grading and scheduling outside this mapping.

## Grammar practice

- For [grammar practice](behaviour.md#grammar-practice), index stored cards by note, lexeme, card type and feature key. Recompute the applicable forms under the write lock at start. Append only missing `cardAdded` events. Accept historical `formChoiceChanged` records during replay and ignore them for selection and scheduling.
- Use the same eligibility checks for counts, preview and every start. In `planForms`, exclude unsupported questions and cards whose lexeme ID differs from the active link, including when the link is absent. Creation requires a reliably generated form. For eligible stored cards, overlay refreshed wording when available and retain stored wording offline if a spelling or dictionary copy is missing. Leave the replay payload intact.
- Require a reliable definite article for Gender even on reuse. Stored wording alone cannot establish it. If uncertain, omit Gender and retain the saved vocabulary text. Otherwise replace the article with `___` in both prompt and reminder, show the full noun on reveal and include the base-language meaning on both faces.
- After replay the plan scales with stored cards and candidate forms. [Restore](../restore-backup/behaviour.md) rejects independent identities for the same logical card to protect both histories.

## Boundaries and design

| Layer | Responsibility |
| --- | --- |
| `core/selection` | Pure classification and queue selection from a supplied snapshot, time, session size, minimum new count and injected randomness. Validate inputs; select due and new cards from the [session rules](behaviour.md#reference) and shuffle the combined selection. No storage, clock or UI access; supplied randomness makes tests deterministic. |
| `modules/study` | Read and replay one event snapshot, derive active reviews, obtain the clock once, and return selection plus empty-state information. Continue validating each grade against current storage. |
| `app` | `DueSummary.vue` shows separate counts from the same classification; `StartSession.vue` owns accessible controls, fixed in-memory queue, failure paths and summary. Refresh after saved reviews and note creation, on visibility and periodically. Ignore stale asynchronous results. |
| `infra` | Persist the learner's session defaults as a pair in existing settings, included in backups. Atomically compare and replace invalid saved defaults and append a separate local recovery record containing the original value and replacement; a concurrent change is re-read rather than overwritten. The recovery log is not backed up. See [restore rules](../restore-backup/behaviour.md) for settings history. No network or persisted queue is required. |

The due count is due **now**, not by end of today. Re-read before starting rather than assuming a displayed count is still current. Active reviews after undo determine classification; no daily usage is counted. Grade-validation failures remain visible; see [scheduling](../scheduling/implementation.md#what-a-review-does) for grading when the clock moves back. No cross-window reservation is implied: a fixed snapshot can be stale and each write still validates against current history.

Replay and sorting cost grow with event and card counts; count refreshes and session starts must not introduce per-card storage reads.

For [corrections](behaviour.md#correct-a-note), embed the note editor with an explicit note ID and return the fixed deck with the saved note. Update the session maps before closing the editor. Track skipped question IDs for the retired word on that note and report their total separately in the summary. Test return to the same prompt or revealed answer, summary totals, failed writes, independent cards, resume and midnight expiry.

## Card visibility

- Store one setting per card, `cardVisibility:<card ID>`, so independent writes share the atomic settings update and backup path. The value is `suspended`, `active` or the instant when a [**burial**](../../glossary.md#bury) ends. Filtering costs one lookup per card.
- A [**suspension**](../../glossary.md#suspend) lasts until an explicit `active` value replaces it. **Burial** stores the next local midnight as an absolute instant. Expiry needs no write. Keys for deleted cards are inert.
- Record each change in the [settings history](../restore-backup/implementation.md#common-log-conventions) in the same transaction, under the same key. Cite every [**head**](../../glossary.md#head) for that card. Cards need no default entry.
- Give a value without history the stable entry used for other plain settings, with an unknown time. Startup records it. It has no effect once a change with a time competes with it.
- Resolve several **heads** by applying them in order of time, then ID, and skipping a **burial** while the card is **suspended**. Compare **heads** only, so a change that someone already replaced has no influence. Without any recorded time, prefer `suspended`, then the latest instant, then `active`.
- The result depends only on the combined records, so [**sync**](../syncing-data/behaviour.md#r2--what-travels) and [**restore**](../restore-backup/behaviour.md#combining-rules) write no decision.
- Each change adds one small record that is never removed.

## Documents

Align scheduling documentation and user-facing help with the agreed definitions. Mark both study-session documents current only when code and scenarios agree.

## Verification

- Compare preview and study for [examples 16 and 17](../generating-inflected-forms/behaviour.md#acceptance-examples). Check separate lines for *das Haus*, *Dativ* and *Singular*, both *dem Haus* and *dem Hause* on one schedule, and *manger*, *Passé composé* and *je* with *j’ai mangé* on reveal.
- Restore a linked *tour* offline without its dictionary copy. Verify counts, preview and start retain a supported stored plural and omit unreliable Gender. Clear the link and verify only vocabulary remains, with history intact. Choose *la tour* and check `___ tour` on prompt and reminder, *la tour* on reveal and “tower” on both faces.

- Alternate decks and directions offline. Check language attributes, target grammar code, missing references, invalid pairs and no saved review before grading.
- Compare Gender and Plural in preview and study for *Lehrer* and *Haus*. Verify that only the article changes for *Lehrer* on Plural and that neither objective adds a number cue.
- Test read-only preview, overlapping starts, rollback, conflicting hints, relinking and suspension. Refresh alternatives on a reviewed card and verify the earlier snapshot, original wording and history survive a backup round trip.
- Unit-test selection with fixed timestamps and controlled randomness: size and new-card minimum, shortages of either or both kinds, ties, combined shuffle preserving the selected cards, future cards, repeated sessions without daily limits, active-review undo and invalid inputs.
- Test study integration with in-memory storage: fresh snapshots, empty results, stale or concurrent data, storage failures and no lost or duplicate review on retry.
- Test invalid saved defaults, atomic recovery and its record, concurrent changes, and read and write failures separately from learner input validation.
- Component-test each journey and exception, loading and retry, fixed queue and Again, summaries, accessible labels and focus. Check keyboard operation and responsive layouts at desktop and mobile widths, including offline use.
- Check recognition, production and grammatical questions before and after reveal, including visual order and prominence, cues, direction, language attributes and answer focus.
- Existing scheduler and storage tests continue to cover replay and append-only history; verify that older backups still load and local filters migrate once when Study opens.