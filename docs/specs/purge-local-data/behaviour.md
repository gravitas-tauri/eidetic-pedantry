# Purge local data

Status: current. [Implementation](implementation.md).

## Purpose

A learner can remove the app's local data to recover from damaged data or start a fresh import. Purging is a deliberate exception to the append-only event log: it removes the whole local history, saved lexemes and lexicon checks rather than recording note deletions. It cannot be undone inside the app.

Purging does not repair damaged backups, delete saved files, clear other sites' data, or remove data from another device or from Google Drive. Recovery of damaged remote data is out of scope. [Repair local data](../repair-local-data/behaviour.md) is a proposed alternative for readable damaged events. See [Back up data](../backup-data/behaviour.md), [Restore a backup](../restore-backup/behaviour.md) and [Import notes](../note-importing/behaviour.md).

## Start fresh on this device

- I open **Purge local data** from Settings or an eligible [storage error](../local-storage/behaviour.md). The dialog needs no preliminary read or count.
- I see “This permanently removes all notes, cards, review history and settings on this device. This cannot be undone in the app. Saved backup and note files are not removed.”
- I can cancel, leave or back up without removing anything. If storage cannot open, the dialog explains why backup is unavailable.
- Only confirming **Purge local data** starts removal. Controls and tabs are unavailable during “Removing local data…”. Repeated confirmations do nothing.
- After fresh storage opens, focus moves to “Local data removed from this device.” I can go to Study, open Import notes or open Restore backup, in that order.

## If removal is interrupted

- A blocking window keeps removal pending. I am asked to close the other windows. Controls stay disabled until removal finishes.
- If removal fails, nothing is removed. I can cancel or try again with a fresh confirmation.
- If I close or reload during removal I check the data on reopening. Removal either completed or left everything intact.
- If removal succeeded but storage cannot reopen, I see “Local data was removed, but storage could not be opened. Check your browser settings and reload.” Import and restore wait until storage opens.

## Reference

### Scope

The operation removes the complete local event log, including deleted notes and undone reviews; all local settings; the local settings recovery log; any local event repair recovery copies; and this device's [**sync**](../../glossary.md#sync) connection, identity and record of earlier exchanges. Notes, cards, decks and schedules derived from those events disappear with them. It also discards in-memory session and page state that could otherwise write old data back. It does not remove the app, its offline assets, browser data belonging to other sites, saved backup or note files, copies in Google Drive, or data on another device. It works offline and without an account. An already empty data set can be purged with the same confirmation and result.

The confirmation applies to the whole local data set at the instant of removal, including data saved by another window after the warning appeared. Other current app windows stop using their old data and require a reload before further work. Unsaved work in those windows is not saved by the purge. An older window may fail or lose its work; no special coordination with older app versions is required.

## Decisions

- The warning does not depend on reading or replaying the data: corrupted content must not prevent recovery. Browser-level storage failures can still prevent removal.
- Purging settings and recovery records as well as events gives a genuinely fresh device, including recovery from corrupted settings.
- Backup is offered but not required: damaged data may be impossible to export. The app cannot guarantee a backup was saved or is restorable.
- Purge is local only and does not delete remote data. Another device may still need it, and it can restore this one. Starting a separate collection and deleting remote copies are deferred.
- Purge ends the **sync** connection so that earlier history cannot return by itself. Connecting again is a fresh decision under the [rules for joining existing history](../syncing-data/behaviour.md#r5--administrative-removal).
- Cross-version coordination for the brief transition from older app versions is not warranted for this private app's two users; an older open window may error or lose work.

## Acceptance examples

- All events, settings and recovery records are gone; import starts empty; saved files and offline assets remain.
- Confirmation and removal do not require reading or replaying events.
- From a startup error, the warning is reachable without successfully opening normal services; successful removal opens empty storage.
- Cancel, navigation, backup and closing before confirmation remove nothing.
- Rapid confirmations start one removal.
- A blocked removal stays pending and reports no success; closing the blocking window allows it to finish.
- A rejected removal leaves all data intact; retry requires a new confirmation.
- Closing during removal leaves either all or none of the local data, never a partial set.
- Removal succeeds but reopening fails: report removal separately from the opening failure.
- With empty storage, the same warning and confirmation lead to an empty usable app.
- Data committed before removal is included; the other window must reload before further work.
- Purge while an exchange waits for a response, in this window or another. The app stays empty and disconnected after the response arrives and after a reload.
- A rejected removal keeps the **sync** connection and changes waiting to be sent.
- Keyboard operation, focus and announcements work offline on phone and desktop. At 320 CSS pixels wide, all three completion actions remain visible without overlap or horizontal scrolling. Each shows keyboard focus and opens its destination by keyboard or touch.
