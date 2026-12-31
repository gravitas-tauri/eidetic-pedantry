# Syncing data between devices

Status: planned. [Behaviour](behaviour.md).

## Boundaries and identity (R1, R5, R6)

- [**Core**](../../glossary.md#core--infra--modules--app) defines a provider-independent [**port**](../../glossary.md#port) for complete enumeration, reading by opaque identity, creating a copy and replacing an owned copy. Return observed revisions and distinguish unavailable access, incomplete reads, rejected writes and uncertain outcomes.
- The Drive [**adapter**](../../glossary.md#adapter) in `src/infra` owns Google Identity Services, file IDs, pagination and HTTP. Feature actions consume interfaces. Wire services and lifecycle signals in `src/app`. Inject time and ID sources. Keep local startup independent of Google.
- Load Google only on opt-in. Request only `drive.appdata` from a user gesture. Keep tokens in memory. An installed iPhone [**PWA**](../../glossary.md#pwa) can block automatic windows. Allow manual reconnection after long absences without assuming silent renewal.
- Verify a stable provider account identifier under that scope before learning-data access. Compare it with the local binding on every reconnection. Missing or mismatched identity blocks transfer. Verify feasibility with synthetic data before enabling the integration. Any broader permission needs separate agreement.
- Use one collection per account within the main application’s private namespace in [**appDataFolder**](../../glossary.md#appdatafolder). Use a fixed namespace across installations so simultaneous first connections discover each other. Isolate experimental samples and unrelated files.
- In [**IndexedDB**](../../glossary.md#indexeddb--dexie), persist the binding, random installation ID, active owned file ID, observed revisions, pending publication and last confirmed exchange. Share them between windows using the same store. Exclude these from portable histories. A new store generates a fresh identity. Never adopt a remote file by name or by an imported ID.

## Portable history (R2, R3, R6)

- Version the envelope separately from the enclosed [**backup**](../../glossary.md#backup) format. Include the installation ID, a unique publication ID and one complete payload. Compare canonical payload bytes independently of envelope identity.
- Encode version 1 as a UTF-8 JSON object with exactly `version`, `installationId`, `publicationId` and `payload`. Both IDs are non-blank strings. Require a version 2 **backup** with an explicit `savedLexemes` array so a missing collection cannot be mistaken for an empty one. Reject duplicate keys throughout.
- Reuse the [**restore**](../../glossary.md#restore) validators and [replay design](../restore-backup/implementation.md). Validate each input, union all records before resolving settings, then replay the complete combination. Reject incompatible versions, malformed ancestry and unequal contents for a shared ID.
- Check divergent [**note**](../../glossary.md#note) edits before committing. Replay replaces whole snapshots and can silently hide one edit. Compare the surviving [**heads**](../../glossary.md#head) for each **note** using ancestry. Block different concurrent snapshots until an explicit resolution descends from both. With unknown ancestry, accept a shared prefix and its single continuation, but block divergent histories whose ordering cannot be established. Never infer descent from timestamps alone. A change with unknown ancestry succeeds an earlier one only when every input holding it also holds the earlier one. Treat a deletion as a competing version. Check divergence before replaying the combination, because replay rejects an edit ordered after a deletion without showing both versions.
- Bind the proposed resolution to all displayed **heads**. Recheck the union before accepting it. Append one validated `noteEdited` with every competing ID in `parentIds` and an ordering timestamp after them. Replay the result and commit it with the original branches in the same local transaction. Reuse this record on retry. For legacy inputs, recognise an explicit resolution covering the divergent tips before applying the unknown-ancestry rule.
- Sort the [**event log**](../../glossary.md#event-log) and settings records by timestamp then ID. Sort [**saved lexemes**](../../glossary.md#saved-lexeme) by ID after selecting the newest version. Reject unequal contents at the winning version, including whether the entry is still in the lexicon. Ignore differences between older versions. Canonically order object keys recursively, preserving meaningful array order. Use the same UTF-8 encoding everywhere.
- Preserve unique opaque settings. Reject incompatible opaque values. Treat `preferences` as opaque unless every copy holding it is valid. Identify every disagreeing key or **saved lexeme** and the copies involved. Apply [settings reconciliation](../restore-backup/behaviour.md#combining-rules) to all known settings together. Check each history against its own settings before combining them, and identify the copies at fault. Report every other problem before asking for a choice. Bind choices to the complete combined settings history. If it differs or a choice is missing, ask again without recording anything. Include the recorded decisions in the merged history and persist each resolution once. Reuse committed decisions on retry. Concurrent incompatible resolutions require reconciliation again. Keep known settings present if any copy holds them, even at their defaults.

## Exchange protocol (R2–R6)

1. Acquire a non-waiting exclusive lock shared by every window of the local store. Use Web Locks with `ifAvailable` or equivalent exclusion. Fail closed if exclusion is unavailable. Release on every exit. Keep ordinary local edits independent.
2. Check connection and administrative state. Capture a consistent local history and change marker covering all portable data. Enumerate every page in the namespace, retaining distinct IDs even for identical names. Reject incomplete enumeration, missing known IDs, ownership changes and unsupported copies.
3. Read each new or changed copy. Bracket reads with revision checks and retry unstable reads. Reuse an unchanged revision only with its validated contents or durable proof that the local history incorporates it. Retain sufficient evidence to detect regression of known histories, including lost records or older **saved lexemes**. A fresh installation can only detect omissions for which it has evidence.
4. Build and validate the union. Obtain any required confirmation before committing. Recheck local inputs and observed remote revisions after user interaction. Restart on changes. Commit additions, decisions and pending work atomically against the local marker. Never replace intervening edits. Release the database transaction before network work.
5. Publish the entire resolved payload to the active owned ID only when different. Create a file for the first nonempty publication. Skip creation for an empty union. Record the intended operation durably before sending. Never write another installation’s copy or delete abandoned files.
6. When publishing, confirm identity and payload by fresh readback. Without a write, use the validated copy or confirm that both histories remain empty. Enumerate again and compare the complete ID and revision set, accounting for the verified publication. Recheck local changes and the connection in the final local transaction. Only a stable match advances last success and clears covered work. On drift, remerge once or leave the exchange unconfirmed and retryable. The observations cannot establish a global atomic snapshot.
7. For lost responses or process termination, recover the pending operation before another upload. Rediscover by publication ID and verify contents. If completion remains uncertain, retire that target from further writes and create a fresh owned copy for any needed publication. Keep the old file readable in the union. A late request can then affect only its old target. Never blindly repeat a replacement. Distinguish an unconfirmed first creation from disappearance of an established file.

The browser upload path provides no reliable conditional replacement guarantee. Same-name files can coexist. Treat revisions as observations only. Unique ownership and retirement after uncertain writes protect later publications.

## Lifecycle and administration (R1, R4, R5)

- Implement [timing and follow-up](behaviour.md#r4--timing-completion-and-interruption) with injected clocks and lifecycle signals. Separate same-window coalescing from cross-window exclusion. Keep active study independent of network completion.
- Coordinate [local removal](../purge-local-data/behaviour.md) and [repair](../repair-local-data/behaviour.md) with local commits and publication. Invalidate outstanding callbacks across windows and recheck the store generation before writing. Never recreate a removed store from a late response. A dispatched upload may already have reached Drive.
- Successful removal clears connection and ownership with local data. Require confirmation on every new join to existing history. Persist a block atomically with a repair and check it across reloads before any exchange. Establish how existing repaired stores can be identified before rollout. Ordinary union cannot propagate administrative corrections.

## Cost, verification and documentation

Full publication costs scale with total history. Initial download and validation scale with the sum of all copies. List on each exchange. Defer incremental transfers, compaction and automatic remote cleanup.

| Examples | Verification |
| --- | --- |
| 1–2, 21–22 | Mock account mismatch, cancellation, revocation and expiry. Verify manual recovery after relaunch on installed iPhone and iPad with synthetic accounts and no credential logging |
| 3–7, 13–15, 24, 27, 32 | Permute three inputs, duplicate one, compare canonical bytes and replay. Exercise invalid combinations, divergent **note** snapshots in both orders, conflict cancellation and recorded decisions |
| 8–10, 23, 26, 28, 31 | Inject stale listings, simultaneous creates, interrupted commits, late writes, quota failures and missing copies through a fake **port**. Repeat discovery and convergence with disposable Drive data |
| 11–12, 29–30 | Exercise removal, rejoining and repair across windows, failed transactions and reloads |
| 16–20, 25 | Advance a controlled clock, overlap lifecycle signals and exercise two windows sharing storage in the built **PWA** |

Update setup instructions, account and recovery guidance, and both administrative specs before enabling [**sync**](../../glossary.md#sync) for personal data.
