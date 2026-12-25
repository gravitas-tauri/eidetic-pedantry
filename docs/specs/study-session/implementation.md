# Study sessions: implementation

Status: current. See [behaviour](behaviour.md).

## Start session

Keep Repeat as a device-local snapshot separate from [**saved filters**](../../glossary.md#saved-filter). Treat the deck shortcut as presentation only. Compare its criteria as Recognition and Production with the same source decks. Replay [filter events](../event-log/implementation.md#saved-filters) by normalised criteria. Import local selections once after a successful write. Isolate device-local failures from log replay. Keep unreadable data intact and retain a pending Repeat write and its original value in memory. On retry, keep a newer selection written by another window. After a post-generation failure, reload the preview snapshot before enabling retry. Preserve old backups without filters. Test duplicate, rename, collision, deletion, retry and backup round trips. Independent edits producing different criteria survive a merge.

For J1, share a pure plan between preview and start. Index [**existing cards**](../../glossary.md#existing-card) by [identity](../choosing-inflected-forms/behaviour.md#r3--reuse-the-same-question). Generate candidates per matching word. Under a single storage transaction recheck history, settings and saved words and append the complete batch. Cost scales with history plus candidate forms. Keep preview read-only. Test repeated starts, stale inputs and aborted writes.

Use the same selection for preview and the fresh start snapshot. Derive the note scope from selected grammar objectives and the active lexeme link. The saved lexeme supplies part of speech. When its copy is missing, a stored question for that link still identifies its class. Never infer a link from explicit note grammar. Restrict each grammatical question to its own objective and feature group before ordinary eligibility checks. Consult the note’s source deck language pack before interpreting agreement features as strength and case. Use selectPractice for deck review and learning objectives. Unfiltered counts and statistics read the library directly.

Language packs interpret feature keys and supply safe article formatting. Derive the displayed [prompt](../../glossary.md#prompt) and [answer](../../glossary.md#answer) without rewriting stored questions. Use the same grammar conflict check as the Library and note editor before adding an article to note text. Prefer saved answers over regenerated content. Use a matching saved noun for note expressions and keep the original text when uncertain.
Language packs interpret feature keys and supply safe article formatting. Derive the displayed [prompt](../../glossary.md#prompt) and [answer](../../glossary.md#answer) without rewriting stored questions. Render a revealed recognition answer before its prompt in DOM order while retaining focus on the answer; leave production and grammar question order unchanged. Use the same grammar conflict check as the Library and note editor before adding an article to note text. Prefer saved answers over regenerated content. Use a matching saved noun for note expressions and keep the original text when uncertain.
Language packs interpret feature keys and supply safe article formatting. Derive the displayed [prompt](../../glossary.md#prompt) and [answer](../../glossary.md#answer) without rewriting stored questions. Use the same grammar conflict check as the Library and note editor before adding an article to note text. Use the [regenerated selection](../choosing-inflected-forms/implementation.md) with original wording as fallback. Use a matching saved noun for note expressions and keep the original text when uncertain.

## Boundaries and design

| Layer | Responsibility |
| --- | --- |
| `core/selection` | Pure classification and queue selection from a supplied snapshot, time, session size, minimum new count and injected randomness. Validate inputs; select due and new cards as in J1 and shuffle the combined selection. No storage, clock or UI access; supplied randomness makes tests deterministic. |
| `modules/study` | Read and replay one event snapshot, derive active reviews, obtain the clock once, and return selection plus empty-state information (J1.3, E2, E4–E5). Continue validating each grade against current storage (E6). |
| `app` | `DueSummary.vue` shows separate counts from the same classification; `StartSession.vue` owns accessible controls, fixed in-memory queue, failure paths and summary. Refresh after saved reviews and note creation, on visibility and periodically. Ignore stale asynchronous results. |
| `infra` | Persist the learner's session defaults as a pair in existing settings, included in backups. Atomically compare and replace invalid saved defaults and append a separate local recovery record containing the original value and replacement (E10); a concurrent change is re-read rather than overwritten. The recovery log is not backed up. Restore keeps an existing setting on the device. See [restore rules](../restore-backup/behaviour.md) for settings history. No network or persisted queue is required. |

The due count is due **now**, not by end of today. Re-read before starting rather than assuming a displayed count is still current. Active reviews after undo determine classification; no daily usage is counted. Grade-validation failures remain visible; see [scheduling](../scheduling/implementation.md#what-a-review-does) for grading when the clock moves back. No cross-window reservation is implied: a fixed snapshot can be stale and each write still validates against current history.

Replay and sorting cost grow with event and card counts; count refreshes and session starts must not introduce per-card storage reads.

For E12, embed the note editor with an explicit note ID and return the selected deck with the saved note. Update both session maps before closing the editor so a destination absent at session start resolves without another storage read or queue selection. For E13–E14, store one opaque setting per card ID so independent writes share the existing atomic settings update and backup path. A suspension lasts until an explicit active value replaces it. Burial stores the next local midnight as an absolute instant. Expiry needs no write. Restore keeps existing device values for these keys, outside preference history. Keys for deleted cards are inert. Filtering costs one lookup per card. Test return to the same prompt or revealed answer, summary totals, failed writes, independent cards, resume and midnight expiry.

## Documents

Align scheduling documentation and user-facing help with the agreed definitions. Mark both study-session documents current only when code and scenarios agree.

## Verification

- Unit-test selection with fixed timestamps and controlled randomness: size and new-card minimum, shortages of either or both kinds, ties, combined shuffle preserving the selected cards, future cards, repeated sessions without daily limits, active-review undo and invalid inputs.
- Test study integration with in-memory storage: fresh snapshots, empty results, stale or concurrent data, storage failures and no lost or duplicate review on retry.
- Test invalid saved defaults, atomic recovery and its record, concurrent changes, and read and write failures separately from learner input validation.
- Component-test each journey and exception, loading and retry, fixed queue and Again, summaries, accessible labels and focus. Check keyboard operation and responsive layouts at desktop and mobile widths, including offline use.
- Check recognition and production before and after reveal, including displayed order, direction, language attributes and answer focus; grammar question order remains unchanged.
- Existing scheduler and storage tests continue to cover replay and append-only history; verify that older backups still load and local filters migrate once when Study opens.