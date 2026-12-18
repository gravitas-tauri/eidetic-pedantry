# Note editing

## Scope

A known note can be opened at `#/notes/:id/edit`. Its front and back are required; context and source are optional. Saving trims whitespace and removes empty optional fields. An unchanged normalized note does not produce an event.

Language, tags and identity remain unchanged. Editing a note does not alter its cards, scheduling state or review log. Note discovery is deferred to UC-04 and tag editing to UC-10; language remains fixed under the current deck policy. Editing during a session is outside this increment.

## Note deletion

The direct editor can delete a note after explicit confirmation. The confirmation explains that the note and its cards are removed from current state, while the event log and review history remain; it also warns when an unsaved draft will be lost. Deletion appends a note-deleted event rather than erasing history, so it is not secure erasure. On success the editor returns home. Browsing, deleting from a session, and undoing deletion are outside this increment.

Deletion atomically compares the complete note with the loaded snapshot. A storage failure or stale conflict retains the draft; after a conflict the person can reload deliberately. In-flight operations block other editor actions and navigation. This local comparison does not detect changes subsequently reversed, changes to cards or review history alone, or concurrent changes on another device; cross-device merge conflicts remain out of scope. No migration is required.

## Safety and offline use

The editor uses local storage and does not require a network connection. A failed save keeps the draft for retry. A missing note or storage failure is reported rather than silently discarded. Canceling a changed draft or reloading the latest note requires confirmation before discarding it.

The storage adapter atomically compares the complete note against the loaded snapshot before appending an existing-format note-edited event. If the note is missing or differs, the edit is rejected and the draft is retained. The person can deliberately reload the latest note. Events receive a timestamp later than the current log maximum when necessary; an unrepresentable timestamp fails without writing.

This detects local conflicts by current value, not changes that have since been reversed. Cross-device merge conflicts are outside this increment. No event schema or storage migration is required.

## Glossary

This specification uses the existing glossary terms; no terms are added or changed.