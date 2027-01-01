---
id: BUG-14
title: Avoid a false sync conflict after identical note edits
labels: bug, data
phase: 3
---

Two devices make the same correction to a note offline. Their histories combine without a conflict because the wording matches. Someone then edits the note again, and the next combination reports two competing versions although nobody disagreed.

The later edit records only one of the identical edits as its parent. The other still counts as a competing version. Nothing is lost, but sync would pause for a choice that has already been made. Sync is not available to users yet.

## Relevant specs

- [Syncing data, R3](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/syncing-data/behaviour.md)
- [Sync implementation, portable history](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/syncing-data/implementation.md)

## Examples (optional)

- [ ] Both devices correct "bonjor" to "bonjour" and combine. A later edit to the meaning combines without a conflict.
- [ ] One device restores earlier wording while the other changes it. Both versions still need reconciliation.

## Open questions

- Should a later edit cite every identical version as a parent, or should combining recognise that an identical version was superseded? The first needs no change to conflict detection but does not help edits already saved.

## Out of scope

- Merging different note edits automatically.
