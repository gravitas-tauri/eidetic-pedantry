# Choosing inflected forms — implementation

Status: current. [Behaviour](behaviour.md).

## Boundaries and design

For R1 the lexicon module binds labelled checkboxes to [generator results](../generating-inflected-forms/implementation.md). The editor owns the pending write guard. Keep the selection local to the table and compare it with saved requests. Discard local choices on close. Use the existing [**lexeme link**](../../glossary.md#lexeme-link) read and grammar conflict rules.

For R2 the IndexedDB adapter locks the event log and saved copies together. Core replays state and checks the expected [**note**](../../glossary.md#note), **link**, [**saved lexeme**](../../glossary.md#saved-lexeme) and requests. Resolve selections through the generator under the lock. Use injected IDs and time. Validate the complete batch before appending. Update the editor count without reloading the draft.

For R3 index [**cards**](../../glossary.md#card) by **note**, [**lexeme**](../../glossary.md#lexeme), question kind and [**feature key**](../../glossary.md#feature-key). Each generated `cardAdded` stores the prompt and alternatives and starts requested. Replay `formChoiceChanged` to update the explicit request independently of visibility. Preserve history on deselection.

For R4 filter requests by active **link** before ordinary preferences and visibility in the shared study snapshot. Use the stored question for the prompt and answer with [Study presentation](../study-session/implementation.md#start-session). The scheduler and deck defaults are unchanged.

## Cost and limits

A save reads and replays the log, checks one saved copy and indexes existing questions once. The additional work is linear in **cards** and supported positions. The batch stores only new questions and changed choices. No external lookup or database migration is required. Replay rejects two independently created IDs for the same question during a backup merge. Combining their separate review histories requires a conflict policy.

## Documentation and verification

Keep the viewer, note editor, preferences, [storage](../local-storage/implementation.md) and [backup formats](../file-formats/implementation.md) aligned. Exercise examples 1–3 through offline editor tests and competing IndexedDB writes. Cover 4–6 with replay, study and backup round trips, including malformed data. Check table controls, focus and narrow screens in the built PWA.
