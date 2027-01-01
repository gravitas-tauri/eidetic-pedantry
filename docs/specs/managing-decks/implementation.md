# Managing decks — implementation

Status: current. [Behaviour and scenarios](behaviour.md) · [Layer boundaries](../../development/layer-boundaries.md)

## Boundaries and design

| Layer | Design |
| --- | --- |
| Core model and events | Reuse Deck and the language catalogue. Share name validation across commands. Compare trimmed names with locale-independent lowercase. Create with a fresh generated ID, including during capture and import, and rename by copying the existing [**deck**](../../glossary.md#deck) into `deckChanged`. Store an optional trimmed `description` on the deck and omit it when blank. A rename can change either field. Treat the legacy ID `default` like any other. |
| Core replay | Use deckDeleted carrying the deck ID. Remove the deck from current state and track retired IDs during replay. Reject unknown or populated deletion targets, reuse of retired IDs and later [**note**](../../glossary.md#note) references to missing decks. Preserve historical language locks. Leave scheduler inputs unchanged. |
| Core storage and infrastructure | Expose a deck command through the storage interface. Replay, compare the expected deck, validate against current names and note ownership, and append one event in a single IndexedDB transaction. Return conflicts separately from storage errors. Notify library subscribers after commit, including deletion. |
| Decks module | Own the list, forms and confirmation. Count notes by deck ID in one pass. Keep drafts local, guard pending submissions and report unexpected failures through reportError. Expose the page through the module entry point. |
| App | Wire the Library entry, route and services. Pass the selected deck to capture and preserve it as the return destination from Add and Edit. |

## Deck languages

- Use the local catalogue for [language choices](behaviour.md#deck-languages) and validation. Reject missing, unknown or equal codes. The catalogue works independently of installed language packs.
- Version 2 records store `targetLanguageCode` and `baseLanguageCode` on the deck, and `deckId`, `targetText` and `meaning` on the note. Resolve a [**card**](../../glossary.md#card) through `noteId`. Preserve IDs, optional content, tags and scheduling inputs.
- Keep the pair fixed on rename. Replay tracks each deck referenced by `noteAdded` even after deletion of its last note. Reject later changes to either code, reassignment across pairs and cards without notes.
- At restore preview and commit, compare the final pairs of shared decks in the two source histories. Both creations could sort before either first note, so the combined replay alone can miss a conflict.
- Startup checks compatibility before exposing storage. Unsupported records block opening and remain intact. Use a compatible build for backup before considering purge.

## Compatibility and cost

The JSON reader accepts deckDeleted in the version 1 [**event log**](../../glossary.md#event-log). Older readers reject this unknown event. They also reject a deck with a `description`. Decks without one stay valid. Versions that reserve Default refuse to restore a history that renames or deletes that deck, or gives its name to another. Restore labels a deletion “deck deleted” and replay validates references. The [note design](../note-editing/implementation.md) covers vocabulary card creation.

Each read or command replays the **event log** once. Replay scans current **notes** for each **deck** deletion. For N current **notes**, C **cards** and D current **decks**, the list needs O(N + C + D) extra work, O(N + D) space for counts and one entry per historically used **deck** and one retired ID per deletion. Avoid a second persistent index for two local users. Transaction checks cover local windows only.

## Related documents

See [navigation](../app-navigation/behaviour.md), [deck languages](behaviour.md#deck-languages), [file formats](../../file-formats.md), [backup](../backup-data/behaviour.md), [restore](../restore-backup/behaviour.md) and [repair](../repair-local-data/behaviour.md).

## Verification

Use shared fixtures and deterministic IDs and times. Cover the [acceptance examples](behaviour.md#acceptance-examples).

- **Core.** Exercise name and pair validation, renaming and deleting a deck with the legacy ID, replay after rename and deletion, deleted notes, fresh IDs and unchanged scheduling. Round-trip decks with, without and after clearing a description. Round-trip a backup containing a deleted deck and reject conflicting restore input atomically.
- **Storage.** Test first capture and import after creating another deck, read failure, concurrent transactions, rollback, retry and event counts.
- **Components.** Cover each journey and branch, including keyboard focus, announced errors, repeated clicks and navigation before submission.
- **Browser.** Check desktop and mobile layouts, offline reload, two windows, and capture and study after deck operations.
- **Language pairs.** Test every ordered pair, unknown codes, blanks, deleted notes and incompatible reassignments. Compare two legacy Default decks with the same ID on restore and reject incompatible pairs without writing.
