# Repair local data: implementation notes

Status: planned alternative for [#93](behaviour.md).

## Boundaries

Follow the [layer boundaries](../../development/layer-boundaries.md). This is an administrative recovery operation, separate from ordinary append-only event writes and additive restore.

| Layer | Responsibility | Unchanged |
| --- | --- | --- |
| `src/core` | Pure inspection, version-specific repair proposals, validation, replay and preview; expose unresolved problems. | Normal event and scheduler semantics |
| `src/core/storage` | Define raw snapshot and atomic recovery-copy-and-replacement capability, with stale and failure outcomes. | Ordinary append and restore contracts |
| `src/infra/storage` | Read raw stored records and keys; preserve originals and replace the log atomically in IndexedDB and memory adapters. | Settings and saved files |
| `src/modules` | Show accessible problems, editable choices, preview and explicit confirmation. | Capture and review workflows |
| `src/app` | Offer recovery independently of normal service creation and invalidate stale services after saving. | Offline assets |

## Design

- **J1.1–J1.3, E1–E4.** Inspect raw records without requiring successful event decoding or normal service startup. Preserve ordering, keys and structured values; distinguish a supported-version unknown type from an unsupported version. Reuse strict validation and replay without weakening the normal backup reader. Generate deterministic proposals only for documented rules. Locate errors even when IDs or types are absent; show data only locally.
- **J1.4.** Apply choices to a separate in-memory snapshot, validate every record and replay the entire proposed log. Show an exact diff, including removed fields and events, before enabling confirmation. Removal or replacement may expose further dependent errors; never cascade deletion automatically.
- **J1.6, E6–E9.** In one transaction over event and recovery stores, compare the complete raw snapshot and existing recovery-copy state to the inspected versions, retain the original records without overwriting prior copies, and replace the event records. Abort on any mismatch or failure. Preserve original storage keys and values in the recovery copy. Use equivalent atomic semantics for the memory adapter. Disable navigation and duplicate submission while committing; do not claim a cancelled transaction when the browser may still commit.
- **J1.7.** Discard projections, page and session state derived from the old log and reopen normal services only after commit. A coordination design must prevent other windows, including older clients, from writing stale state; this is unresolved and blocks implementation until demonstrably safe.
- **E1, E8.** Expected invalid data, unsupported versions and stale snapshots are not unexpected errors. Report unexpected failures with `reportError`, without record contents, IDs or setting values. Show the prescribed feedback.
- **Future sync.** Do not reuse ordinary union-by-ID merge for repaired or removed events. Define identity, provenance, conflict and deletion semantics before enabling repair with sync.

## Cost and limits

Inspection, preview and snapshot comparison require reading the complete event log; replay also depends on log size. Holding original and proposed records in memory and retaining an on-device recovery copy can exceed storage or memory limits, particularly on mobile. Failure must leave the original intact. The recovery copy on the same device is not an independent backup and can be lost with browser storage. Browser-level corruption may make inspection impossible. Recovery-copy schema, raw export, restore and cross-version coordination require a design before implementation; neither a usable recovery journey nor sync safety is implied by retaining records.

## Documents to update

- Keep [purge](../purge-local-data/behaviour.md) consistent with recovery-copy removal and distinguish repair from purge.
- Specify recovery-copy export and restore before implementation; align [backup](../backup-data/behaviour.md), [restore](../restore-backup/behaviour.md) and [file formats](../../file-formats.md) without implying the existing JSON backup preserves malformed records.
- Define propagation and conflicts in a future sync specification before enabling repair with sync.

## Verification

Check the [acceptance examples](behaviour.md#acceptance-examples) alongside the tests below.

| Scenarios | Checks |
| --- | --- |
| 1–6 | Unit-test supported and newer versions, extra and missing fields, unknown types, explicit choices, dependent events, exact diffs and deterministic replay; assert untouched records and order. |
| 7–8, 12 | Component-test cancellation, duplicate activation, edit and preview, focus, error announcements, offline use and narrow and desktop layouts. |
| 9–11 | Test both adapters with concurrent changes, recovery-copy conflicts, injected transaction failures, quota errors and interruption. Assert original records and keys survive and no partial state is committed. Browser-test cross-window and cross-version coordination before shipping. |