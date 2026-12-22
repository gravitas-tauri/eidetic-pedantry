# Choosing deck languages

Status: current. [FD-23 #97](https://github.com/gravitas-tauri/eidetic-pedantry/issues/97) · [Behaviour](behaviour.md) · [Layer boundaries](../../development/layer-boundaries.md)

## Boundaries and design

| Layer | Responsibility | Paths |
| --- | --- | --- |
| Core model | Give Deck required targetLanguageCode and baseLanguageCode. Give Note deckId, targetText and meaning. Remove languageCode from both records. Resolve CardRecord through noteId and derive deck membership without an independent card deckId. Preserve IDs, optional content, tags and scheduling inputs. | J1–J3 |
| Core events | Validate deckChanged against a shared local language catalogue and compare canonical codes. Reject missing, unknown or equal codes. Track deck IDs referenced by noteAdded throughout replay, including deleted notes. Reject changes to either code for those decks. Check note ownership on add and edit, and note existence on cardAdded. | J1, E2, E3, E7 |
| Core presentation logic | Resolve card → note → deck from replayed maps. Return prompt and answer text with their respective codes for recognition and production. Keep the target code separate for grammar. Return a typed failure for invalid references. Keep scheduling, grading, selection policy and other card types outside this mapping. | J2, J3, E7, E8 |
| Storage port and infrastructure | Within one local write transaction read the latest deck, compare both codes and append deckChanged only for creation, then noteAdded and cardAdded. Abort the batch on any error. Return a distinct conflict result with the winning pair. Reuse this check for subsequent note saves. | J1, E1–E5 |
| Capture, note edit and list | Bind labelled controls to the shared catalogue. Keep draft state separate from persisted data. Revalidate at submission, guard pending saves and refresh both labels on conflict. Use the same field labels across modules. | J1, E1–E6 |
| Study | Resolve each question independently. Render the direction with accessible wording and set the lang attribute on each side from its own code. Reuse reveal and grade controls. Test production with a supplied card record. | J2, J3, E7, E8 |

Modules consume core types and ports through their public interfaces. App composition supplies adapters. Report unexpected read, write and resolution errors through [reportError](../../../src/shared/reportError.ts). Handle validation and competing writes as expected outcomes.

## Persistence and limits

The [file formats](../file-formats/implementation.md) use version 2 deck, note and card records. Startup checks the log before exposing services. Incompatible records block opening and leave the database intact. A compatible build is needed for backup before any deliberate purge. There is no conversion or automatic deletion.

[Restore](../restore-backup/behaviour.md) compares each shared deck’s final pair in the two histories at preview and commit. Two creations can sort before either first note, so replaying the merged history alone could silently reinterpret one source. [Import](../note-importing/behaviour.md) checks both codes against the selected pair. Simple rows use the selected pair.

[Replay](../scheduling/implementation.md) sorts the log and tracks one additional set entry per deck ever used. [Library and editing](../note-editing/implementation.md) read notes, cards and decks in one snapshot. [Study](../study-session/behaviour.md) indexes its snapshot by ID for two lookups per card. The catalogue needs no network request or pack download.

## Verification

| Scenarios | Tests |
| --- | --- |
| 1, 5, 12 | Unit-test every ordered code pair, blanks and unknown codes. Replay attempted changes to each code before use, after use and after deletion. Reject note reassignment across language pairs. Reopen local storage and check exact event counts and ownership. |
| 2, 3, 10, 11, 13 | Feed both card types and alternating decks through core and Study tests. Assert text, direction, language attributes, target grammar code, missing references, invalid pairs and no review writes before grading. |
| 4–9, 12 | Exercise capture with a failing read, invalid choices, delayed saves, double submit, abandonment and retry. Race two storage connections with matching and differing pairs. Inject failure at the final append and verify rollback. |
| 1–3, 5, 6, 10 | Run offline on desktop and phone layouts. Check keyboard order, focus, accessible labels, retained drafts and answers hidden until reveal. |
| 1, 10 | Round-trip a fresh backup. Reject incompatible payloads without mutating local data. |
