---
update: #91
base: 257ea7e1b1247ee44934e3859b03f11c68b1ce01976df84fea42979e7de1093b
title: Record and merge settings history
labels: data, foundation
phase: 1
depends-on: FD-28
---

Keep a separate, recoverable settings log so settings can be merged without silently discarding independent choices. When choices conflict, the learner decides which value to keep.

Changes settings backup and restore behaviour from #56 and #57; their existing format stores plain values and restore keeps the device's value. This work is separate from the spaced-repetition session selection in #77.

## Behaviour

- On installation, create a default entry for each setting as its first entry. Preserve defaults from both histories when merging, even when they differ.
- Record settings separately from the note and review event log. A setting may be a single value or a tuple, dictionary or object. Compare structured values by their properties, not identity or property order. Session size and minimum new-card count form one setting, chosen as a pair.
- Join histories at their latest shared entry, or at their respective default entries if they have no shared entry. If one history extends the other, retain the longer history without asking.
- If independently changed histories have identical latest values, merge them and keep the entry with the later timestamp. If their latest values differ, show both values and their reported timestamps and ask the learner which to keep. Record every conflict decision so it is retained across merges.
- If the chosen entry has the later timestamp, keep it. If it is earlier or tied, record the chosen value as a new entry timestamped the later of the current time and one millisecond after the other latest entry.
- Timestamp subsequent edits with the later of the current time and one millisecond after the latest change, including future-dated changes.
- Make the log and merge decisions recoverable through backup and restore. Preserve existing settings and support existing backups; do not silently discard settings or history on errors.

## Acceptance criteria

- [ ] Each setting starts with a default; independently initialised histories join at their defaults when no entry is shared, and both defaults remain in the merged history.
- [ ] An extension merges without a prompt; diverged histories with equal latest values merge without a prompt and retain the later-timestamped entry as current.
- [ ] Diverged histories with different latest values show both complete values and reported times; the learner's choice and a merge decision are recorded. Session settings are chosen as a complete pair.
- [ ] Choosing an earlier or equally timestamped value creates a new entry using the specified timestamp rule, including when the rejected entry is future-dated; choosing a later value keeps its entry and records the decision.
- [ ] A later edit is not hidden by a future-dated entry. Structured values with equal properties compare equal regardless of property order.
- [ ] Backup and restore preserve settings history and decisions; an existing backup remains recoverable. A failed operation does not silently lose settings or history.
- [ ] Tests cover independent defaults, extensions, matching and conflicting branches, tied timestamps, future timestamps, repeated merges and structured values.

## Out of scope

- Session queue selection and session controls (#77).
- A general settings screen (#60) and a sync service.

## Open questions

- How are equal timestamps resolved when latest values match, or when independently created defaults differ?
- How are more than two divergent branches presented and resolved, and how are older plain-value backups represented in the settings history?

