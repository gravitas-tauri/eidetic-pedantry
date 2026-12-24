# Study sessions: implementation

Status: planned. See [behaviour](behaviour.md).

## Filter a session

Keep criteria in Study memory. Load choices locally on demand. At start use fresh replayed data, reading saved lexemes for inherited grammar. In core selection, match notes before cards and report missing requested questions separately from existing cards. An empty card type group covers all playable types in both results. For each matched note, check recognition, production and available forms in its source deck’s target language. Keep matching independent of due dates and visibility. Intersect the result with the normal Study candidates before queue selection. Preserve the unfiltered snapshot for the overview.

## Boundaries and design

| Layer | Responsibility |
| --- | --- |
| `core/selection` | Pure classification and queue selection from a supplied snapshot, time, session size, minimum new count and injected randomness. Validate inputs; select due and new cards as in J1 and shuffle the combined selection. No storage, clock or UI access; supplied randomness makes tests deterministic. |
| `modules/study` | Read and replay one event snapshot, derive active reviews, obtain the clock once, and return selection plus empty-state information (J1.3, E2, E4–E5). Continue validating each grade against current storage (E6). |
| `app` | `DueSummary.vue` shows separate counts from the same classification; `StartSession.vue` owns accessible controls, fixed in-memory queue, failure paths and summary. Refresh after saved reviews and note creation, on visibility and periodically. Ignore stale asynchronous results. |
| `infra` | Persist the learner's session defaults as a pair in existing settings, included in backups. Atomically compare and replace invalid saved defaults and append a separate local recovery record containing the original value and replacement (E10); a concurrent change is re-read rather than overwritten. The recovery log is not backed up. Current restore keeps an existing setting on the device; general settings history and conflict-aware merging are separate work in [#91](https://github.com/gravitas-tauri/eidetic-pedantry/issues/91). No network or persisted queue is required. |

The due count is due **now**, not by end of today. Re-read before starting rather than assuming a displayed count is still current. Active reviews after undo determine classification; no daily usage is counted. Grade-validation failures remain visible; see [scheduling](../scheduling/implementation.md#what-a-review-does) for grading when the clock moves back. No cross-window reservation is implied: a fixed snapshot can be stale and each write still validates against current history.

Replay and sorting cost grow with event and card counts; count refreshes and session starts must not introduce per-card storage reads.

For E12, embed the note editor with an explicit note ID and return the selected deck with the saved note. Update both session maps before closing the editor so a destination absent at session start resolves without another storage read or queue selection. For E13–E14, store one opaque setting per card ID so independent writes share the existing atomic settings update and backup path. A suspension lasts until an explicit active value replaces it. Burial stores the next local midnight as an absolute instant. Expiry needs no write. Restore keeps existing device values for these keys, outside preference history. Keys for deleted cards are inert. Filtering costs one lookup per card. Test same-side return, summary totals, failed writes, independent cards, resume and midnight expiry.

## Documents

Align scheduling documentation and user-facing help with the agreed definitions. Mark both study-session documents current only when code and scenarios agree.

## Verification

- Unit-test selection with fixed timestamps and controlled randomness: size and new-card minimum, shortages of either or both kinds, ties, combined shuffle preserving the selected cards, future cards, repeated sessions without daily limits, active-review undo and invalid inputs.
- Test study integration with in-memory storage: fresh snapshots, empty results, stale or concurrent data, storage failures and no lost or duplicate review on retry.
- Test invalid saved defaults, atomic recovery and its record, concurrent changes, and read and write failures separately from learner input validation.
- Component-test each journey and exception, loading and retry, fixed queue and Again, summaries, accessible labels and focus. Check keyboard operation and responsive layouts at desktop and mobile widths, including offline use.
- Existing scheduler and storage tests continue to cover replay and append-only history; verify no backup format or migration changes.