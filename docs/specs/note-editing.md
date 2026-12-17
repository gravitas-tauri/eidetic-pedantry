# Note editing

## Scope

A known note can be opened at `#/notes/:id/edit`. Its front and back are required; context and source are optional. Saving trims whitespace and removes empty optional fields. An unchanged normalized note does not produce an event.

Language, tags and identity remain unchanged. Editing a note does not alter its cards, scheduling state or review log. Note discovery is deferred to UC-04 and tag editing to UC-10; language remains fixed under the current deck policy. Editing during a session and deletion are outside this increment.

## Safety and offline use

The editor uses local storage and does not require a network connection. A failed save keeps the draft for retry. A missing note or storage failure is reported rather than silently discarded. Canceling a changed draft or reloading the latest note requires confirmation before discarding it.

The storage adapter atomically compares the complete note against the loaded snapshot before appending an existing-format note-edited event. If the note is missing or differs, the edit is rejected and the draft is retained. The person can deliberately reload the latest note. Events receive a timestamp later than the current log maximum when necessary; an unrepresentable timestamp fails without writing.

This detects local conflicts by current value, not changes that have since been reversed. Cross-device merge conflicts are outside this increment. No event schema or storage migration is required.

## Glossary

This specification uses the existing glossary terms; no terms are added or changed.