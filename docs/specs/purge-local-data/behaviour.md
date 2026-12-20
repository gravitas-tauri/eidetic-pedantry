# Purge local data: functional specification

Status: planned. Issue: [#93](https://github.com/gravitas-tauri/eidetic-pedantry/issues/93). Design: [implementation](implementation.md).

## Purpose

A learner can remove the app's local data to recover from damaged data or start a fresh import. Purging is a deliberate exception to the append-only event log: it removes the whole local history rather than recording note deletions. It cannot be undone inside the app.

Purging does not repair damaged backups, delete saved files, clear other sites' data, or remove data from another device. Sync and remote corruption recovery are out of scope. [Repair local data](../repair-local-data/behaviour.md) is a proposed alternative for readable damaged events. See [Back up data](../backup-data/behaviour.md), [Restore a backup](../restore-backup/behaviour.md) and [Import notes](../note-importing/behaviour.md).

## Where it fits

From Home or the local-storage startup error, the person opens **Purge local data**. They review the warning and explicitly confirm. After success they can return Home, import notes or restore a backup.

```mermaid
flowchart TD
  J1s1["J1.1 Home or storage error"] --> J1s2["J1.2 Purge local data"]
  J1s2 -->|Cancel or leave| E1["E1 Leave without purging"]
  J1s2 --> J1s3["J1.3 Confirm purge"] --> J1s4["J1.4 Remove local data"]
  J1s3 -->|Repeated selection| E2["E2 Ignore repeat"] --> J1s4
  J1s4 -->|Another window blocks removal| E3["E3 Close other windows"] --> J1s4
  J1s4 -->|Removal fails| E4["E4 Cannot purge"] --> J1s2
  J1s4 -->|Page closes| E5["E5 Close during removal"]
  J1s4 --> J1s5["J1.5 Purge complete"] --> J1s6(["J1.6 Home, import or restore"])
  J1s4 -->|Storage cannot reopen| E6["E6 Purged but cannot reopen"]
  J1s4 -->|Newer database version| E7["E7 Newer data protected"] --> J1s2
```

## Journey J1: Start again on this device

**Who and when.** A learner with 128 notes and 1,284 events has saved a backup and wants to import a corrected note file from scratch.

**Start.** Home, or the local-storage startup error.

1. **Person** selects **Purge local data**.
2. **App** shows "Purge local data" and "This permanently removes all notes, cards, review history and settings on this device. This cannot be undone in the app. Saved backup and note files are not removed." It offers **Back up data**, **Cancel** and **Purge local data**. It does not read or count the data before allowing confirmation.
3. **Person** selects **Purge local data** to confirm.
4. **App** disables the controls, shows "Removing local data…" and removes the [local data](#scope) as one operation. It opens fresh empty storage.
5. **App** moves focus to "Local data removed from this device." It offers **Home**, **Import notes** and **Restore backup**.
6. **Person** selects **Import notes**.

**End.** The import page opens with no notes, cards, history or saved settings on this device. The previously saved files are unchanged.

**Paths that leave this journey:** E1 (J1.2), E2 (J1.3), E3–E7 (J1.4).

## Exception paths

### E1: Leave without purging

- **Branches from:** J1.2. **When:** the person selects **Cancel**, follows **Back up data**, navigates away or closes the page before confirming.
- **Path:**
  1. **App** leaves without removing data. **Back up data** opens the backup journey when storage is available; from the startup error the app explains "Local storage must open before a backup can be made." and keeps the warning open.
- **Ends:** The chosen destination or the end of the task, or J1.2 after the explanation. Local data is unchanged.

### E2: Repeat confirmation

- **Branches from:** J1.3. **When:** the person activates the confirmation more than once.
- **Path:**
  1. **App** ignores further activations while the operation is pending.
- **Ends:** J1.4 continues with one removal.

### E3: Another window blocks removal

- **Branches from:** J1.4. **When:** another connection prevents local data from being removed.
- **Path:**
  1. **App** shows "Close other windows of this app to finish removing local data. Removal is still pending." It keeps the controls disabled.
  2. **Person** closes the other windows.
- **Ends:** J1.4 continues. No success is claimed before removal completes.

### E4: Cannot purge

- **Branches from:** J1.4. **When:** the browser rejects the removal operation.
- **Path:**
  1. **App** shows "Could not remove local data. Nothing was removed. Please try again." and offers **Try again** and **Cancel**.
  2. **Person** selects **Try again**.
- **Ends:** J1.2, requiring confirmation again. Local data is unchanged.

### E5: Close during removal

- **Branches from:** J1.4. **When:** the person closes or reloads the page while removal is pending.
- **Path:**
  1. **App** does not claim success. The browser may complete the removal or leave the local data unchanged.
  2. **Person** reopens the app and checks their data before retrying or importing.
- **Ends:** Home or the local-storage startup error. The removal is all-or-nothing; saved files are unchanged.

### E6: Purged but cannot reopen

- **Branches from:** J1.4. **When:** removal succeeds but fresh storage cannot be opened.
- **Path:**
  1. **App** shows "Local data was removed, but storage could not be opened. Check your browser settings and reload." It does not offer import or restore until storage opens.
- **Ends:** The local-storage startup error. The local data is removed; saved files are unchanged.

### E7: Newer data protected

- **Branches from:** J1.4. **When:** the local database was created by a newer app version.
- **Path:**
  1. **App** shows "This data belongs to a newer version of the app. Open that version to manage it." It does not remove data.
- **Ends:** J1.2. Local data is unchanged.

## Reference

### Scope

The operation removes the complete local event log, including deleted notes and undone reviews; all local settings; the local settings recovery log; and any local event repair recovery copies. Notes, cards, decks and schedules derived from those events disappear with them. It also discards in-memory session and page state that could otherwise write old data back. It does not remove the app, its offline assets, browser data belonging to other sites, saved backup or note files, or data on another device. It works offline and without an account. An already empty data set can be purged with the same confirmation and result.

The confirmation applies to the whole local data set at the instant of removal, including data saved by another window after the warning appeared. Other open app windows must stop using their old data and reload before further work. Unsaved work in those windows is not saved by the purge.

## Decisions

- The warning does not depend on reading or replaying the data: corrupted content must not prevent recovery. Browser-level storage failures can still prevent removal.
- Purging settings and recovery records as well as events gives a genuinely fresh device, including recovery from corrupted settings. The confirmation states this explicitly; whether settings should instead be retained is an open product decision.
- Backup is offered but not required: damaged data may be impossible to export. The app cannot guarantee a backup was saved or is restorable.
- A future sync feature must treat this as local removal, not as deletion of remote events. When off-device storage exists, it must copy the remotely stored data back to the device; it must not upload an empty log as a deletion. How and when that happens, and how to handle offline or corrupt remote data, belongs in the sync specification. Until then there is no remote copy or automatic repopulation.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | All events, settings and recovery records are gone; import starts empty; saved files and offline assets remain. |
| 2 | J1 with unreadable or inconsistent events | Confirmation and removal do not require reading or replaying events. |
| 3 | J1 from startup error | The warning is reachable without successfully opening normal services; successful removal opens empty storage. |
| 4 | E1 | Cancel, navigation, backup and closing before confirmation remove nothing. |
| 5 | E2 | Rapid confirmations start one removal. |
| 6 | E3 | A blocked removal stays pending and reports no success; closing the blocking window allows it to finish. |
| 7 | E4 | A rejected removal leaves all data intact; retry requires a new confirmation. |
| 8 | E5 | Closing during removal leaves either all or none of the local data, never a partial set. |
| 9 | E6 | Removal succeeds but reopening fails: report removal separately from the opening failure. |
| 10 | E7 | A newer database is not removed. |
| 11 | J1 with empty storage | The same warning and confirmation lead to an empty usable app. |
| 12 | J1 with another window | Data committed before removal is included; the other window cannot write its stale in-memory state back afterward. |
| 13 | J1 and E1–E7 | Keyboard operation, focus and announcements work offline on phone and desktop. |

## Open questions

- **Scope:** should settings and settings recovery records be purged with the event log? Proposed: yes, as above, to recover from corrupted settings and ensure a fresh start.
- **Future sync:** should remote data return automatically or only after an explicit sync? Proposed: automatic restoration once sync is available, without propagating the local purge; specify its offline and conflict behaviour with sync.
- **Concurrent versions:** how can an older or suspended app window be prevented from upgrading or writing stale state during removal? Proposed: agree a cross-version coordination protocol before implementation; do not ship until its guarantees can be demonstrated or the behaviour is revised.