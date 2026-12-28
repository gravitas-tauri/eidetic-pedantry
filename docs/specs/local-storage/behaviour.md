# Local storage

Status: current. [Implementation](implementation.md).

## Purpose

A learner can reopen saved work on this device offline. This covers access to local data. Individual journeys describe their own save controls and errors.

## Reopen my work

- I open the installed app offline. Once it checks my local records I can open Library and [edit my saved notes](../note-editing/behaviour.md).
- If I see “Storage unavailable” I can check browser settings and reload. I never get a temporary empty library in place of saved work.
- If an upgrade is blocked I close the other app windows and reload. Purge is unavailable for this condition.
- An unsupported event or payload stops normal access and leaves the data intact. [Purge](../purge-local-data/behaviour.md) requires separate confirmation.
- If another window invalidates this connection I see “Local data changed in another window. Reload this window before continuing.”

## Reference

Opening older local data preserves every record. Older app versions cannot write after upgrade. A failed transaction leaves no partial write. Browser storage can be cleared or evicted. Keep a separate [backup](../backup-data/behaviour.md).

## Acceptance examples

- One saved note remains visible offline.
- No edits can be made in a temporary library.
- Unsupported records remain intact.
- The window requests a reload before further work.
