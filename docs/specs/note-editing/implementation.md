# Note management: implementation notes

Status: current. Companion to the [functional specification](behaviour.md). This is not a commitment to implement sync or compaction.

## Boundaries and storage

Capture lives in `src/modules/capture`, listing in `src/modules/note-list`, editing and deletion in `src/modules/note-edit`, and the hash routes in `src/app/router.ts`. Services inject storage, clock, IDs and, where needed, the scheduler. The browser adapter uses IndexedDB; the memory adapter is isolated and non-persistent, primarily for tests. Settings are stored separately from events. The list reads `Storage.readLibrary()` on each visit and offers retry on failure.

The append-only event log is the source of truth. `reduceEvents` replays it to derive current notes, cards, decks and active reviews; `readNotes()` and `readCards()` replay rather than reading a separate materialized projection. Replay validates metadata and references, deduplicates identical event IDs, rejects conflicting IDs, and orders by UTC timestamp then ID. Invalid history fails rather than silently dropping data. There is currently no event-log roll-up, compaction, snapshot or deletion of historical events; growing logs entail repeated full reads and replay. Any future roll-up needs an explicit recovery, review-history, export and sync design before changing that guarantee.

## Writes and ordering

Import, capture and editing separate recognised labels from the text through the same function. A contradiction returned by it is a validation error on the target text, checked in the save command as well as the page. The editor uses the pack’s field definitions to label read-only hints and offers deletion for each. Deleted hints participate in dirty checks and the [**note**](../../glossary.md#note) event.

For [Edit note](behaviour.md#edit-a-note), compare the normalized draft, remaining hints and dictionary decision with their loaded values. Use the same comparison for Save and the submit guard. Disable Save while both match, including after undoing all changes. A changed dictionary decision alone enables Save subject to validation and pending writes. Suggestions and dictionary details do not count as edits.

For [inherited grammar](behaviour.md#inherited-grammar), show dictionary details and find conflicts in core from the draft’s remaining hints and matching [**saved lexeme**](../../glossary.md#saved-lexeme). Reuse the language pack’s compatibility rules. Hold a choice, the hints it would remove and any deleted hints in the draft until Save. Use the same [dictionary choices](../linking-notes-to-lexemes/implementation.md#boundaries-and-design) in Library and Study. Share the offline read and invalidate stale suggestions when the draft word changes. Recompute on draft or linked word changes without a second library scan. Resolution costs one pass over the fields and word flags. Test compatibility, hint deletion, removal by a contradicting choice, clearing, missing evidence, relinking and persistence in core and editor tests. No storage or file format migration is required.

Derive grammar warnings from the linked saved copy and explicit fields in memory. Reuse the Library link snapshot and the Study session snapshot. Never persist warnings.

Grammar is optional on schema 2 notes. Backups and app note files follow [file formats](../../file-formats.md). Test offline creation, manual correction, clearing, conflict protection and untouched card state.

Capture prepares a provisional deck, note and both vocabulary cards with sorted event IDs. In the write transaction the adapter compares the selected deck’s language pair, omits a matching deck creation and rejects a conflicting or stale selection. The batch timestamp advances past the latest stored timestamp as needed. Validation and append share the transaction.

An edit sends a complete replacement note in `noteEdited`; deletion sends the note ID in `noteDeleted`. Both compare the entire loaded note snapshot with current derived state by canonical value inside the same IndexedDB readwrite transaction as validation and append. Card type edits also check the relevant current cards and visibility under the write lock and commit note, card and visibility changes atomically. Missing or changed data rejects the save without partial writes. The memory adapter follows the same contract. Edits require matching IDs; edits with both unchanged normalized content and an unchanged dictionary decision return without checking staleness or writing. A changed edit or deletion gets a valid unique event ID and a timestamp strictly later than the current log maximum when the supplied clock is not later; timestamp overflow fails atomically.

The list derives options from the local snapshot and filters it in memory. Each query scans the notes and their searchable content once. Only row rendering and deletion focus use the filtered rows. No search terms enter storage or the URL.

For [first capture](behaviour.md#my-first-note), generate the deck ID and apply the deck creation rules inside the transaction. Append `deckChanged`, then `noteAdded` and both `cardAdded` events. A name taken by another window rejects the save. The page then reloads the decks and selects the one with that name, keeping the draft. For an existing deck whose pair changed, return a distinct conflict with the saved pair so the editor can refresh both language labels. Editing keeps the deck fixed.

Test competing connections with identical and different names, delayed or repeated submission, abandonment, failure on the final append and retry. Reopen offline and check exact event counts, ownership and unchanged reviews.

On replay, `noteEdited` replaces note content without changing cards. `noteDeleted` removes the note and its cards from derived state, but leaves prior events and active review records in history. This does not erase content from IndexedDB or backups. Local transactions do not resolve cross-device conflicts, causal ordering or merged-log conflicts. The [deck language design](../managing-decks/implementation.md#deck-languages) defines record versions.

Both forms share grammar fields and a debounced draft lookup. Capture stores an explicit selection with the note and cards. Edit checks the saved input and prior decision in the transaction that writes the link. Commit associated note edits atomically. A link-only change writes no content event. Saving a completed lookup without a decision follows the content write. Report partial success and retain that lookup for retry. A choice that contradicts hints [commits their removal with the link](../linking-notes-to-lexemes/implementation.md#boundaries-and-design), so a failed link leaves those hints in place.

## Offline and retry mechanics

`vite-plugin-pwa` builds the service worker and precaches the app shell; after an initial successful load it can serve the app offline, subject to browser caching and storage availability. IndexedDB is the local working copy; local saves remain available without the optional online lookup. There is no sync queue, server acknowledgement, automatic retry or background upload. The app reports success after local persistence, not remote backup. Browser storage eviction or clearing site data can remove local data.

An IndexedDB read or write failure rejects the operation; write validation and appends share a transaction and an abort leaves no partial batch. UI handlers report unexpected failures through `reportError`, show user-facing feedback and retain in-memory input. The person retries explicitly. A stale conflict is an expected separate condition, not an automatic retry: reloading is confirmed because it replaces the draft on success. A reload failure or missing note does not replace the draft. Drafts are not persisted across reloads or crashes. Initial load errors provide retry; a missing note is distinct from a storage error.

## Verification expectations

- In Library and Study, open an unchanged note, change its meaning and revert it. Assert Save is disabled, enabled and disabled in sequence. Submitting the unchanged draft writes nothing. Save a dictionary-only change and reopen to check it persisted without changing note content.

- Test the list with combined criteria, no matches, reset and keyboard focus.
- Test capture atomicity, required fields, normalization, first-deck name races and failure retention; test the list's loading, empty, retry, navigation and refresh states.
- Test edit/delete success, protected fields, unchanged edits, stale and missing notes, retained drafts, explicit confirmations and failures. Exercise concurrent IndexedDB connections, ordering, clock rollback and overflow, plus memory adapter parity.
- Verify replay retains event and review history while deletion removes only the target note's cards. Exercise offline use after precaching and storage failure separately; offline availability does not imply backup or sync.
- Cover defaults, existing notes, creation and suspension/resumption, unchanged schedules, duplicate prevention, concurrent windows, transaction rollback and backup compatibility in both adapters.

## Glossary

Uses existing [glossary](../../glossary.md) terms; no terms are added or changed.