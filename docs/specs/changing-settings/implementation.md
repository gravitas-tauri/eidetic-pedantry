# Changing settings implementation

Status: current. [Behaviour and issue](behaviour.md).

## Boundaries and design

- Core validates the preferences object and session limits (J1, E2). Replay and FSRS stay independent.
- Study shares one snapshot calculation for counts and selection. Two lookup maps cost linear space and time in notes and decks plus one pass over cards.
- The app routes Data to Settings. A local draft handles E1–E6. The route guard and a temporary beforeunload listener cover pending writes (E8). The form clears feedback on change after the selection updates. Theme preview rolls back on unmount to the last saved value (E3). The shell reads theme on opening and shared colour tokens style the document.
- Settings saves preferences and edited session limits in one read-write transaction, comparing the original values for each key written (E6). Study saves update only studySession. Memory mirrors IndexedDB. Each changed preference or session pair appends an entry to its own history in the same transaction. See [restore](../restore-backup/implementation.md) for ordering and cost.

## Documents and verification

[Navigation](../app-navigation/behaviour.md), [Study](../study-session/behaviour.md) and the [glossary](../../glossary.md) cover the connections. Exercise J1 and E1–E6 in mounted forms, J1 with study fixtures and E6 against both stores. Check keyboard navigation, narrow layouts and dark colours in a browser.
