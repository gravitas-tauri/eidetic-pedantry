# Repair local data: implementation notes

Status: planned. [Behaviour](behaviour.md).

## Boundaries

Follow the [layer boundaries](../../development/layer-boundaries.md). This is an administrative recovery operation, separate from ordinary append-only event writes and additive restore.

| Layer | Responsibility | Unchanged |
| --- | --- | --- |
| `src/core` | Pure inspection, version-specific repair proposals, validation, replay and preview; expose unresolved problems. | Normal event and scheduler semantics |
| `src/core/storage` | Define raw snapshot and atomic recovery-copy-and-replacement capability, with stale and failure outcomes. | Ordinary append and restore contracts |
| `src/infra/storage` | Read raw stored records and keys; preserve originals and replace the log atomically in IndexedDB and memory adapters. | Settings and saved files |
| `src/modules` | Show accessible problems, editable choices, preview and explicit confirmation. | Capture and review workflows |
| `src/app` | Offer recovery from Settings and local-data startup errors independently of normal service creation, and invalidate stale services after saving. | Offline assets |

## Design

- **Inspection.** Inspect raw records without requiring successful event decoding or normal service startup. Preserve ordering, keys and structured values; distinguish a supported-version unknown type from an unsupported version. Reuse strict validation and replay without weakening the normal backup reader. Generate deterministic proposals only for documented rules. Locate errors even when IDs or types are absent; show data only locally. If the log rebuilds, leave it unchanged and offer Study.
- **Preview.** Apply choices to a separate in-memory snapshot, validate every record and replay the entire proposed log. Show an exact diff, including removed fields and events, before enabling confirmation. Removal or replacement may expose further dependent errors; never cascade deletion automatically.
- **Recovery copies.** Add a dedicated store of immutable copies, each with a unique ID, creation time, record count and ordered pairs of original IndexedDB keys and structured-cloned values. Allocate IDs with `add`, never overwrite. Include every record, even invalid ones and an empty log. The supported raw values are acyclic JSON-value trees with finite numbers and plain objects; fail closed for other structured-clone values rather than silently losing information. Keep copies inside the database; no raw export or import is supported.
- **Atomic save.** In one readwrite transaction over the event, recovery-copy, generation and [sync](#sync-block) stores, compare the complete raw snapshot and relevant copy state to the inspected versions, insert a copy of the current log, replace the event records with their intended keys, advance the generation and block **sync**. Abort on mismatch, unsupported raw values, quota or any failure. Compare keys using IndexedDB key ordering and values recursively by type and content, not JSON stringification. Use equivalent atomic semantics for the memory adapter. Disable navigation and duplicate submission while committing; do not claim a cancelled transaction when the browser may still commit.
- **Restore a local copy.** List copies without decoding events. Preview the full current and selected snapshots and require explicit confirmation. In the same atomic replacement operation, recheck both snapshots and the selected immutable copy, preserve the displaced log as a fresh copy, and restore the selected records with their original keys without replay validation. Require positive safe integer event keys; reject other keys before replacement. IndexedDB does not expose or reset its key generator: clearing the existing store and inserting explicit keys keeps its generator monotonic, possibly leaving gaps. Within the transaction add and delete a probe record with an automatic key; abort unless the probe sorts after every restored key and leaves room for a further safe automatic key. Retain all earlier copies. Return to inspection because the restored log can be invalid. Never use additive backup restore or union-by-ID for this operation.
- **Cross-window safety.** Introduce a database version higher than every released writer, including the recovery and generation stores in the upgrade. Repair is unavailable until the upgrade commits. An older open connection blocks the upgrade until closed; a fixed-version older client cannot reopen the upgraded database. Verify this assumption against every shipped client; if any can open the newer database and write without the gate, do not enable repair until it is excluded. Handle blocked, failed and abandoned upgrade requests without later surprise writes.
- **Generation fence.** Each service instance captures the generation when it reads its initial state. Every operation that can persist data derived from that state, including events, restore, settings and lexicon writes, reads and compares that generation inside the same readwrite transaction as its writes; mismatch aborts before any write. Include the generation store in every such transaction so replacement and writes serialize. Never automatically retry a stale operation with a fresh generation. Memory adapters provide the equivalent shared atomic fence. Notifications can prompt a reload but are not the safety mechanism. On mismatch, disable stale services, discard projections and drafts, and require reload; on successful replacement the initiating window also discards its old state before reopening services. Future writers must obey the same contract.
- **Problems and retry.** Expected invalid data, unsupported versions and stale snapshots are not unexpected errors. Report unexpected failures with `reportError`, without record contents, IDs or setting values. Show the prescribed feedback; after a failed save require confirmation again.

### Sync block

Ordinary union-by-ID cannot carry a removal or correction, so a repaired store takes no part in [**sync**](../../glossary.md#sync). The block and its checks exist ahead of repair itself.

- Every operation that replaces or removes stored events, including restoring a local copy, calls `blockSyncAfterRepair` from `src/infra/storage/syncRecords.ts` inside its own transaction. The call fails if that transaction does not cover the sync store. Let the exception abort the replacement.
- The block belongs to the store, not to a connection or account. Nothing clears it except removal of the whole database.
- The [exchange](../syncing-data/implementation.md#lifecycle-and-administration-r1-r4-r5) reads the block with its first local capture and again in every commit.
- **Provenance.** A store without a block has never been repaired. Until repair exists, the app only adds events or deletes the whole database, and no upgrade rewrites them. Every store that predates the block is therefore unrepaired. This holds only while each replacement sets the block. Events changed outside the app, such as with browser developer tools, cannot be detected.
- Lifting the block needs identity, conflict and deletion rules shared between devices. Define them in the sync spec first.

## Cost and limits

Inspection, preview and snapshot comparison require reading the complete event log; replay also depends on log size. Holding original and proposed records in memory and retaining multiple on-device recovery copies can exceed storage or memory limits, particularly on mobile. Failure must leave the original intact. Copies on the same device are not independent backups and can be lost with browser storage. Browser-level corruption or unsupported raw values may make inspection or exact preservation impossible. Raw file export and import are not provided.

## Documents to update

- Keep [purge](../purge-local-data/behaviour.md) consistent with recovery-copy removal and distinguish repair from purge.
- Keep [backup](../backup-data/behaviour.md), [restore](../restore-backup/behaviour.md) and [file formats](../../file-formats.md) distinct from local copies; the JSON backup does not preserve them or promise to preserve malformed records.
- Keep the [sync rules for administrative removal](../syncing-data/behaviour.md#r5--administrative-removal) consistent with what a repair blocks.

## Verification

Check the [acceptance examples](behaviour.md#acceptance-examples) alongside the tests below.

| Outcome | Checks |
| --- | --- |
| Inspection and preview | Unit-test supported and newer versions, extra and missing fields, unknown types, explicit choices, dependent events, exact diffs and deterministic replay; assert untouched records and order. |
| Interaction and accessibility | Component-test Settings and startup-error entry, cancellation, duplicate activation, edit and preview, return to Study, focus, error announcements, offline use and narrow and desktop layouts. |
| Recovery copies | Round-trip keys, ordering and supported values including malformed records; verify a subsequent automatic key sorts after restored records despite generator gaps. Fail closed on unsupported values. Restore an invalid copy, preserve the displaced log, retain multiple copies and check purge removes them. Test stale selections, cancellation, quota, failures and interruption. |
| Sync block | Replace events and set the block in one transaction. Check every exchange outcome after a reload, a declined and a fresh connection, and a repair at each point where an exchange waits. Abort the replacement and assert that **sync** still works. Upgrade each earlier database version and assert no block. |
| Concurrency and atomicity | Test both adapters with concurrent changes, recovery-copy conflicts, injected transaction failures, quota errors and interruption. Assert original records and keys survive and no partial state is committed. Browser-test a blocked upgrade and older-client reopening, plus transactions started before and after replacement, stale drafts and every fenced writer. Confirm notifications are not required for safety. |