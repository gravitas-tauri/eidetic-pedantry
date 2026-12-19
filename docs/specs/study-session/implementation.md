# Study sessions: implementation

Status: planned. See [behaviour](behaviour.md).

## Boundaries and design

| Layer | Responsibility |
| --- | --- |
| `core/selection` | Pure deterministic classification and queue selection from a supplied snapshot, time, local-day usage and requested size/extra count. Validate inputs; order due and new cards as in J1 and the reference. No storage, clock or UI access. |
| `modules/study` | Read and replay one event snapshot, derive active reviews and first-review usage for the local day, obtain the clock once, and return selection plus empty-state information (J1.3, E2–E5). Continue validating each grade against current storage (E6). |
| `app` | `DueSummary.vue` shows separate counts from the same classification; `StartSession.vue` owns accessible controls, fixed in-memory queue, failure paths and summary. Refresh after saved reviews and note creation, on visibility and periodically. Ignore stale asynchronous results. |
| `infra` | Existing storage and scheduler ports remain unchanged; no network, new event type, migration or persisted queue is required. |

The due count is due **now**, not by end of today. Re-read before starting rather than assuming a displayed count is still current. Active reviews after undo determine classification and daily usage; count each card's first active review only on its local calendar day. Existing clock-order and grade-validation failures remain visible; do not address the separate [clock proposal](../clock-changes.md) here. No cross-window reservation is implied: a fixed snapshot can be stale and each write still validates against current history.

Replay and sorting cost grow with event and card counts; count refreshes and session starts must not introduce per-card storage reads. Very large “all” queues consume memory proportional to selected cards. Avoid an arbitrary hidden cap; investigate optimisation separately if profiling warrants it.

## Documents

Resolve the behaviour's open questions before implementation is final. Update the shared glossary if the terminology is agreed, and align scheduling documentation and user-facing help with the resulting definitions. Mark both study-session documents current only when code and scenarios agree.

## Verification

- Unit-test selection with fixed timestamps: all/20/50, ties, separate due/new, future cards, more than 100 reviews, exhausted and extra allowance, local-day boundaries, active-review undo and invalid inputs.
- Test study integration with in-memory storage: fresh snapshots, saved-first-review counting, empty results, stale or concurrent data, storage failures and no lost or duplicate review on retry.
- Component-test each journey and exception, loading and retry, fixed queue and Again, summaries, accessible labels and focus. Check keyboard operation and responsive layouts at desktop and mobile widths, including offline use.
- Existing scheduler and storage tests continue to cover replay and append-only history; verify no backup format or migration changes.