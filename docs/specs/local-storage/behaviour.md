# Local storage

Status: current. [#124](https://github.com/gravitas-tauri/eidetic-pedantry/issues/124). [#15](https://github.com/gravitas-tauri/eidetic-pedantry/issues/15) · [#16](https://github.com/gravitas-tauri/eidetic-pedantry/issues/16) · [Implementation](implementation.md)

## Purpose

A learner can reopen saved work on this device offline. This covers access to local data. Individual journeys describe their own save controls and errors.

## Where it fits

```mermaid
flowchart TD
  J1s1["J1.1 Open the app"] --> J1s2["J1.2 Read local data"]
  J1s2 --> J1s3["J1.3 Open Library"] --> J1s4["J1.4 See saved notes"]
  J1s2 -->|Cannot open| E1["E1 Storage unavailable"]
  J1s2 -->|Unsupported records| E2["E2 Incompatible data"]
  J1s3 -->|Connection invalidated| E3["E3 Reload required"]
```

## Journey J1. Reopen saved notes

**Start.** A learner has saved one note on this device and opens the installed app offline.

1. **Person** launches the app.
2. **App** opens local data and checks the stored records.
3. **Person** opens Library.
4. **App** shows the saved note.

**End.** The learner can continue [managing notes](../note-editing/behaviour.md). Opening the library leaves the note intact.

**Paths that leave this journey** include E1 and E2 at J1.2 and E3 at J1.3.

## Exception paths

- **E1.** At J1.2 storage cannot open. App shows “Storage unavailable” and advises checking browser settings and reloading. For a blocked upgrade the app shows “Close other windows of this app, then reload this window to finish opening your local data.” It offers no purge link for this condition. Person can retry from J1.1. No temporary library takes the place of saved data.
- **E2.** At J1.2 an event or its payload uses an unsupported format. App explains that the data is unchanged. Normal access stops. [Purge](../purge-local-data/behaviour.md) requires separate confirmation.
- **E3.** At J1.3 another window invalidates this connection. App shows “Local data changed in another window. Reload this window before continuing.” Person reloads at J1.1.

## Reference

Opening older local data preserves every record. Older app versions cannot write after upgrade. A failed transaction leaves no partial write. Browser storage can be cleared or evicted. Keep a separate [backup](../backup-data/behaviour.md).

## Acceptance scenarios

| Path | Expected |
| --- | --- |
| J1 | One saved note remains visible offline. |
| E1 | No edits can be made in a temporary library. |
| E2 | Unsupported records remain intact. |
| E3 | The window requests a reload before further work. |
