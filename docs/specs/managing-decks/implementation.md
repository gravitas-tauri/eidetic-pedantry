# Managing decks — implementation

Status: planned. [Behaviour and scenarios](behaviour.md) · [Layer boundaries](../../development/layer-boundaries.md)

## Boundaries and design

| Layer | Design | Paths |
| --- | --- | --- |
| Core model and events | Reuse Deck, DEFAULT_DECK_ID and the language catalogue. Share name validation across commands. Compare trimmed names with locale-independent lowercase. Create with a fresh ID and rename by copying the existing deck into deckChanged. | J1, J2, E3, E4 |
| Core replay | Introduce deckDeleted carrying the deck ID. Remove the deck from current state and track retired IDs during replay. Reject unknown, default or populated deletion targets, reuse of retired IDs and later note references to missing decks. Preserve historical language locks. Leave scheduler inputs unchanged. | J3, E3, E5 |
| Core storage and infrastructure | Expose a deck command through the storage interface. Replay, compare expected ID and name, validate against current names and note ownership, and append one event in a single IndexedDB transaction. Return conflicts separately from storage errors. Notify library subscribers after commit, including deletion. | J1–J3, E5, E6 |
| Decks module | Own the list, forms and confirmation. Count notes by deck ID in one pass. Keep drafts local, guard pending submissions and report unexpected failures through reportError. Expose the page through the module entry point. | J1–J3, E1–E8 |
| App | Wire the Library entry, route and services. Keep capture and import keyed to DEFAULT_DECK_ID independently of list length. | J1, E1, E8 |

Card defaults require a choice on creation and an editable control for every deck, including Default, and a transactional compare-and-write against the loaded deck. New decks explicitly store both types by default; older decks without stored defaults use recognition only. A failed or stale write preserves existing defaults and cards. Coordinate capture with the selected defaults under the write lock; the [note design](../note-editing/implementation.md) covers card creation and visibility.

## Compatibility and cost

The JSON reader accepts deckDeleted in the version 1 event log. Older readers reject this unknown event. Restore labels it “deck deleted” and replay validates references. Check the persisted representation of card defaults against the [file formats](../file-formats/implementation.md) and restore validation, including older readers and records, before implementation. Note file formats stay unchanged.

Each read or command replays the event log once. Replay scans current notes for each deck deletion. For N current notes and D current decks, the list and command checks need O(N + D) extra work, O(D) space for counts and one retired ID per deletion. Avoid a second persistent index for two local users. Transaction checks cover local windows only.

## Related documents

See [navigation](../app-navigation/behaviour.md), [deck languages](../choosing-deck-languages/behaviour.md), [file formats](../file-formats/implementation.md), [backup](../backup-data/behaviour.md), [restore](../restore-backup/behaviour.md) and [repair](../repair-local-data/behaviour.md).

## Verification

Use shared fixtures and deterministic IDs and times. Numbers refer to the [acceptance scenarios](behaviour.md#acceptance-scenarios).

- **Core (1–3, 6–8).** Exercise name and pair validation, protected targets, replay after rename and deletion, deleted notes, fresh IDs and unchanged scheduling. Round-trip a backup containing a deleted deck and reject conflicting restore input atomically.
- **Storage (4, 5, 8–10).** Test first capture and import after creating another deck, read failure, concurrent transactions, rollback, retry and event counts.
- **Components (1–11).** Cover each journey and branch, including keyboard focus, announced errors, repeated clicks and navigation before submission.
- **Browser (1–4, 8, 11).** Check desktop and mobile layouts, offline reload, two windows, and capture and study after deck operations.
- **Card defaults (12–13).** Cover Default and named decks, old records, offline persistence, stale edits, failed writes and unchanged existing cards and review history.
