# Changing settings implementation

Status: current. [Behaviour](behaviour.md).

## Boundaries and design

- Core validates the preferences object and session limits. Replay and FSRS stay independent.
- Study shares one snapshot calculation for counts and selection. Two lookup maps cost linear space and time in notes and decks plus one pass over cards.
- Settings at `#/data` shows saved values. Each preference opens a separate [dialog](../app-navigation/behaviour.md#going-back). Only the mounted editor holds a draft. On dismissal the theme returns to the saved value. A route guard and temporary beforeunload listener cover pending writes.
- After a preference save or restore, read both settings from storage to include concurrent edits to the other key. Keep the write result separate from the refresh result. Ignore earlier reads that finish later. A failed refresh offers retry without exposing stale values.
- Each dialog compares its original value and writes one key in the same transaction. Theme preserves valid legacy fields in preferences. Session defaults compares the complete studySession pair, including an absent original value. Study can still save the pair without an expected value. Both storage adapters share the comparison and record changes in [settings history](../restore-backup/implementation.md).

## Documents and verification

[Navigation](../app-navigation/behaviour.md), [Study](../study-session/behaviour.md) and the [glossary](../../glossary.md) cover the connections. Exercise saved defaults, theme preview and rollback, invalid input, load and save failures, conflicts and pending-write guards in mounted forms; check selection with study fixtures and conflicts against both stores. Check keyboard navigation, narrow layouts and dark colours in a browser.
