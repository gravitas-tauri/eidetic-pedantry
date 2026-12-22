# IndexedDB storage

`createIndexedDbStorage` opens the local `eidetic-pedantry` database (or an explicitly supplied name) and returns the storage interface plus `close()`. The application wiring is responsible for opening it, handling errors and closing it when no longer needed. Connections close on a version change; callers must reopen before further operations.

Database version 2 includes stores for saved lexemes and checks alongside an auto-incremented event store in append order and a separate settings store. Append validation and insertion run in one read-write transaction, including across connections. Notes and cards are rebuilt from the stored log using the supplied scheduler, so incompatible scheduler state can prevent projection or append. Settings are replaced atomically. Operations reject on storage or transaction failure; callers must surface errors rather than assuming data was saved.

Future database migrations belong in the versioned upgrade transaction in `src/infra/storage/indexeddb.ts`. They must preserve existing data and be tested from every supported older version. Opening a database from a newer app version fails instead of downgrading it. Record `schemaVersion` values are separate from the IndexedDB database version.

Verify upgrades, failed writes and concurrent appends in [IndexedDB tests](../../../tests/indexeddb.test.ts). See [behaviour](behaviour.md).