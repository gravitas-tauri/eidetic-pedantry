# Purge local data: functional specification

Status: current. Issues: [#111](https://github.com/gravitas-tauri/eidetic-pedantry/issues/111), [#93](https://github.com/gravitas-tauri/eidetic-pedantry/issues/93). Design: [implementation](implementation.md).

## Purpose

A learner can remove the app's local data to recover from damaged data or start a fresh import. Purging is a deliberate exception to the append-only event log: it removes the whole local history, saved lexemes and lexicon checks rather than recording note deletions. It cannot be undone inside the app.

Purging does not repair damaged backups, delete saved files, clear other sites' data, or remove data from another device. Sync and remote corruption recovery are out of scope. [Repair local data](../repair-local-data/behaviour.md) is a proposed alternative for readable damaged events. See [Back up data](../backup-data/behaviour.md), [Restore a backup](../restore-backup/behaviour.md) and [Import notes](../note-importing/behaviour.md).

## Where it fits

From Data or the local-storage startup error, the person opens **Purge local data**. They review the warning and explicitly confirm. After success they can go to Study, import notes or restore a backup.

```mermaid
flowchart TD
  J1s1["J1.1 Data or storage error"] --> J1s2["J1.2 Purge local data"]
  J1s2 -->|Cancel or leave| E1["E1 Leave without purging"]
  J1s2 --> J1s3["J1.3 Confirm purge"] --> J1s4["J1.4 Remove local data"]
  J1s3 -->|Repeated selection| E2["E2 Ignore repeat"] --> J1s4
  J1s4 -->|Another window blocks removal| E3["E3 Close other windows"] --> J1s4
  J1s4 -->|Removal fails| E4["E4 Cannot purge"] --> J1s2
  J1s4 -->|Page closes| E5["E5 Close during removal"]
  J1s4 --> J1s5["J1.5 Purge complete"] --> J1s6(["J1.6 Study, import or restore"])
  J1s4 -->|Storage cannot reopen| E6["E6 Purged but cannot reopen"]
```

## Journey J1: Start again on this device

**Who and when.** A learner with 128 notes and 1,284 events has saved a backup and wants to import a corrected note file from scratch.

**Start.** Data, or the local-storage startup error.

1. **Person** selects **Purge local data**.
2. **App** shows "Purge local data" and "This permanently removes all notes, cards, review history and settings on this device. This cannot be undone in the app. Saved backup and note files are not removed." It offers **Back up data**, **Cancel** and **Purge local data**. It does not read or count the data before allowing confirmation.
3. **Person** selects **Purge local data** to confirm.
4. **App** disables the controls, hides the tabs, shows "Removing local data…" and removes the [local data](#scope) as one operation. It opens fresh empty storage.
5. **App** moves focus to "Local data removed from this device." Below the message, it offers three separate links with space between them. Tab moves through **Study**, **Import notes** and **Restore backup** in that order. The links wrap to fit narrow screens.
6. **Person** selects **Import notes**.

**End.** The import page opens with no notes, cards, history or saved settings on this device. The previously saved files are unchanged.

**Paths that leave this journey:** E1 (J1.2), E2 (J1.3), E3–E6 (J1.4).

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
- **Ends:** Study or the local-storage startup error. The removal is all-or-nothing; saved files are unchanged.

### E6: Purged but cannot reopen

- **Branches from:** J1.4. **When:** removal succeeds but fresh storage cannot be opened.
- **Path:**
  1. **App** shows "Local data was removed, but storage could not be opened. Check your browser settings and reload." It does not offer import or restore until storage opens.
- **Ends:** The local-storage startup error. The local data is removed; saved files are unchanged.

## Reference

### Scope

The operation removes the complete local event log, including deleted notes and undone reviews; all local settings; the local settings recovery log; and any local event repair recovery copies. Notes, cards, decks and schedules derived from those events disappear with them. It also discards in-memory session and page state that could otherwise write old data back. It does not remove the app, its offline assets, browser data belonging to other sites, saved backup or note files, or data on another device. It works offline and without an account. An already empty data set can be purged with the same confirmation and result.

The confirmation applies to the whole local data set at the instant of removal, including data saved by another window after the warning appeared. Other current app windows stop using their old data and require a reload before further work. Unsaved work in those windows is not saved by the purge. An older window may fail or lose its work; no special coordination with older app versions is required.

## Decisions

- The warning does not depend on reading or replaying the data: corrupted content must not prevent recovery. Browser-level storage failures can still prevent removal.
- Purging settings and recovery records as well as events gives a genuinely fresh device, including recovery from corrupted settings.
- Backup is offered but not required: damaged data may be impossible to export. The app cannot guarantee a backup was saved or is restorable.
- Purge is local only and does not delete remote data. Future sync behaviour is deferred: options include resyncing an existing catalogue or starting a fresh one, using distinct catalogue identities, allowing other clients to switch, and removing orphaned catalogues. These are possibilities for the sync design, not current behaviour.
- Cross-version coordination for the brief transition from older app versions is not warranted for this private app's two users; an older open window may error or lose work.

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
| 10 | J1 with empty storage | The same warning and confirmation lead to an empty usable app. |
| 11 | J1 with another current window | Data committed before removal is included; the other window must reload before further work. |
| 12 | J1 and E1–E6 | Keyboard operation, focus and announcements work offline on phone and desktop. At 320 CSS pixels wide, all three completion links remain visible without overlap or horizontal scrolling. Each shows keyboard focus and opens its destination by keyboard or touch. |