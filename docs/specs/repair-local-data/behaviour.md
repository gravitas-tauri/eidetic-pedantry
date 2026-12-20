# Repair local data: functional specification

Status: planned alternative for [#93](https://github.com/gravitas-tauri/eidetic-pedantry/issues/93). Design: [implementation](implementation.md).

## Purpose

A learner can inspect damaged local event records and propose repairs rather than [purging local data](../purge-local-data/behaviour.md). Repair may change or remove historical events and can change notes, cards and schedules. It is an exceptional recovery operation, not an ordinary edit or review.

Repair covers readable local event records only. It does not repair settings, backup files, browser-level storage corruption or remote data. It works offline without an account. [Restore backup](../restore-backup/behaviour.md) remains an additive operation and does not repair a file or replace local history.

## Where it fits

From Home or a local-data startup error, the person opens **Repair local data**, inspects a proposed repair, confirms it and returns Home. [Purge local data](../purge-local-data/behaviour.md) remains a separate, more destructive option.

```mermaid
flowchart TD
  J1s1["J1.1 Home or local-data error"] --> J1s2["J1.2 Inspect local data"]
  J1s2 -->|Cannot read or unsupported version| E1["E1 Cannot inspect"]
  J1s2 -->|No problems| E2["E2 Nothing to repair"]
  J1s2 --> J1s3["J1.3 Review problems"]
  J1s3 -->|Manual decision needed| E3["E3 Choose a repair"] --> J1s3
  J1s3 -->|Unresolved or invalid result| E4["E4 Repair incomplete"] --> J1s3
  J1s3 -->|Cancel or leave| E5["E5 Leave without changes"]
  J1s3 --> J1s4["J1.4 Preview repair"] --> J1s5["J1.5 Confirm repair"] --> J1s6["J1.6 Save repair"]
  J1s4 -->|Cancel or leave| E5
  J1s5 -->|Repeat selection| E6["E6 Ignore repeat"] --> J1s6
  J1s6 -->|Data changed| E7["E7 Inspect again"] --> J1s2
  J1s6 -->|Write fails| E8["E8 Cannot save"] --> J1s4
  J1s6 -->|Close or reload| E9["E9 Close during save"]
  J1s6 --> J1s7["J1.7 Repair complete"] --> J1s8(["J1.8 Home"])
```

## Journey J1: Recover a readable event log

**Who and when.** A learner has 128 notes and 1,284 local events. One version 1 event contains an extra field that the app can identify as unsupported.

**Start.** Home or a local-data startup error.

1. **Person** selects **Repair local data**.
2. **App** shows "Checking local data…" and inspects a snapshot without changing it.
3. **App** highlights event 1,042 of 1,284, its available type, time and ID, and the extra field. It shows the original field and value beside the proposed removal, with "Proposed changes are not saved yet." It offers **Preview repair** and **Cancel**.
4. **Person** selects **Preview repair**. **App** validates the complete proposed log and rebuilds notes and cards from it. It shows "1 event changed, 0 events removed. Repair can change notes, cards and review schedules." It lists each change and offers **Save repair** and **Cancel**.
5. **Person** selects **Save repair**.
6. **App** shows "Saving repair…", blocks repeated selection and navigation, and atomically preserves the exact original local event records as a recovery copy and replaces the local event log with the validated proposal.
7. **App** focuses "Repair saved. The original records are preserved on this device." and offers **Home**. It invalidates stale in-memory state before normal work resumes.
8. **Person** selects **Home**.

**End.** Home uses the repaired log; the original event records remain in the recovery copy. Settings and saved files are unchanged.

**Paths that leave this journey:** E1–E2 (J1.2), E3–E5 (J1.3), E5 (J1.4), E6 (J1.5), E7–E9 (J1.6).

## Exception paths

### E1: Cannot inspect

- **Branches from:** J1.2. **When:** storage or records cannot be read, or the database, event or record version is unsupported or newer than this app understands.
- **Path:**
  1. **App** shows "These records cannot be safely inspected with this version. No data was changed." It offers **Cancel** and points to **Purge local data**, warning that purge permanently removes local data.
- **Ends:** End of task; local data is unchanged. An unknown event type within a supported version takes E3 instead.

### E2: Nothing to repair

- **Branches from:** J1.2. **When:** all records validate and the complete log rebuilds successfully.
- **Path:**
  1. **App** shows "No problems found in local events." and offers **Home**.
- **Ends:** Home; no data is changed. The check cannot guarantee historical accuracy.

### E3: Choose a repair

- **Branches from:** J1.3. **When:** an event has an unknown type, a missing field without an approved default, or another problem without a safe automatic proposal.
- **Path:**
  1. **App** highlights the record and reason. For an unknown type it offers known event types as possible replacements, without claiming one is correct, and **Remove event**. It shows original values and makes required fields editable for a selected type.
  2. **Person** selects a replacement type and supplies the required fields, or explicitly chooses **Remove event**. The app marks this as a proposed change, not a saved change.
- **Ends:** J1.3. The person can revise the choice; no local data is changed.

### E4: Repair incomplete

- **Branches from:** J1.3. **When:** a problem is unresolved, a chosen value is invalid, or the proposed log cannot be rebuilt, including after an event is removed.
- **Path:**
  1. **App** shows "Repair is incomplete. No data has been changed." It identifies the remaining field or event and the reason, including downstream events that depend on a removed event. It offers editing or cancellation.
- **Ends:** J1.3; no local data is changed. It never silently removes dependent events.

### E5: Leave without changes

- **Branches from:** J1.3, J1.4. **When:** the person cancels, navigates away or closes before confirming.
- **Path:**
  1. **App** discards the proposal.
- **Ends:** The chosen destination or end of task; local data is unchanged.

### E6: Repeat confirmation

- **Branches from:** J1.5. **When:** the person activates **Save repair** again while saving.
- **Path:**
  1. **App** ignores repeated activations.
- **Ends:** J1.6 continues with one save.

### E7: Data changed during repair

- **Branches from:** J1.6. **When:** local events or an existing recovery copy differ from the inspected snapshot.
- **Path:**
  1. **App** shows "Local data changed. Check it again before saving." It discards the stale proposal without writing.
- **Ends:** J1.2 with a fresh inspection; no data is overwritten.

### E8: Cannot save

- **Branches from:** J1.6. **When:** preserving the original or saving the proposed log fails, including insufficient storage.
- **Path:**
  1. **App** shows "Could not save the repair. Local data was not changed." and offers **Try again** and **Cancel**.
- **Ends:** J1.4; retry requires confirmation again. Neither a partial repair nor a partial recovery copy is stored.

### E9: Close during save

- **Branches from:** J1.6. **When:** the page closes or reloads during saving.
- **Path:**
  1. **Person** reopens the app and checks whether the repair was saved.
- **Ends:** Home or the local-data startup error. Either the original log remains unchanged, or the complete repaired log and recovery copy were saved together.

## Reference

The inspection reports record position and the reason; it shows available event ID, type and time without assuming malformed fields exist. The person can inspect original values locally. Diagnostics must not include stored content. The preview lists every removed or changed field and event, old and new values, and the number of changed and removed events; it must not claim the resulting history is historically accurate.

| Problem | Proposal |
| --- | --- |
| Extra field on a known, supported record | Propose removing that field; show its value before confirmation. Never strip fields from an unsupported version. |
| Missing field | Propose a default only where a documented, version-specific rule establishes its meaning. Otherwise ask the person for a valid value. Never invent IDs, timestamps, grades or historical facts. |
| Unknown event type in a supported version | Ask the person to choose a known type and its required values, or explicitly remove that event. Never infer a replacement or silently discard it. |
| Invalid field or inconsistent history | Highlight the problem; ask for an explicit correction when supported, otherwise leave it unresolved. Revalidate the entire proposal after every decision. |

The untouched records keep their contents and order. The recovery copy retains the original event records including malformed values, order and storage keys; it is not overwritten by later repairs. Repair cannot proceed if the original cannot be preserved. The recovery copy is separate from the event log, is not replayed or merged, and is included in local purge. Saved backup files are not changed. The current backup format does not promise to export malformed records or the recovery copy.

## Decisions

- Preview and explicit confirmation apply even to automatic proposals: removing a field or supplying a default can lose meaning.
- Replacing or removing events is a deliberate exception to append-only history. A successful validation proves structural and replay consistency, not truth. The original recovery copy reduces, but does not eliminate, the risk of loss.
- No default is approved by this draft. Each future automatic default requires a documented rule and tests before it is offered.
- There is no sync today. Repair must not be used with future sync until its design resolves conflicting copies of the same event ID and propagation of removals; union-by-ID alone cannot represent this repair.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | Extra field is previewed then removed only on confirmation; original records and untouched events are preserved. |
| 2 | J1 with a missing field | An approved version-specific default is proposed; an unapproved default is never invented. |
| 3 | E1 | Unreadable records or newer versions are not altered or stripped. |
| 4 | E2 | Valid, replayable data is unchanged. |
| 5 | E3 | Unknown type requires an explicit replacement with valid values or explicit removal; original is visible. |
| 6 | E4 | Missing required values and dependent events prevent saving; nothing is silently removed. |
| 7 | E5 | Cancellation and leaving before confirmation write nothing. |
| 8 | E6 | Repeated confirmation saves once. |
| 9 | E7 | Another window changes events or the recovery copy after inspection; no stale proposal is saved. |
| 10 | E8 | Inject failures during recovery-copy creation and log replacement; neither is partially committed. |
| 11 | E9 | Interruption leaves either the original or the repaired log plus its complete recovery copy. |
| 12 | J1 and E1–E9 | Keyboard operation, focus and announcements work offline on phone and desktop. |

## Open questions

- **Scope:** should this alternative repair only local events, or also settings and damaged backup files? Proposed: local events only; specify other sources separately.
- **Recovery copy:** how should the person export or restore the original malformed records, and how should multiple repairs retain copies? Proposed: retain copies without overwrite; define a raw export and restore journey before implementation.
- **Concurrency and sync:** how should old windows be prevented from writing stale state, and how should a repaired history be represented across devices? Proposed: require a verified cross-version coordination and sync protocol before supporting those cases; do not ship guarantees that cannot be enforced.