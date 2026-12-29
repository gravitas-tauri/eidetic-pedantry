# Changing settings implementation

Status: current. [Behaviour](behaviour.md).

## Boundaries and design

- Core validates the preferences object and session limits. Replay and FSRS stay independent.
- Study shares one snapshot calculation for counts and selection. Two lookup maps cost linear space and time in notes and decks plus one pass over cards.
- The app routes Settings at `#/data`. A local draft handles validation, load and save failures, and conflicts. The route guard and a temporary beforeunload listener cover pending writes. The form clears feedback on change after the selection updates. Theme preview rolls back on unmount to the last saved value. The shell reads theme on opening and shared colour tokens style the document.
- The Settings form stays mounted behind data dialogs. After a successful restore, one fresh read replaces the draft and its rollback values. Ignore earlier reads that finish later. A failed refresh offers retry without exposing a stale form.
- Settings saves preferences and edited session limits in one read-write transaction, comparing the original values for each key written. Study saves update only studySession. Memory mirrors IndexedDB. Each changed preference or session pair appends an entry to its own history in the same transaction. See [restore](../restore-backup/implementation.md) for ordering and cost.

## Documents and verification

[Navigation](../app-navigation/behaviour.md), [Study](../study-session/behaviour.md) and the [glossary](../../glossary.md) cover the connections. Exercise saved defaults, theme preview and rollback, invalid input, load and save failures, conflicts and pending-write guards in mounted forms; check selection with study fixtures and conflicts against both stores. Check keyboard navigation, narrow layouts and dark colours in a browser.
