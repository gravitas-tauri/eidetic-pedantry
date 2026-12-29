# Temporary plan for Drive sync — 28 December 2026

**Resume at the protocol discussion.** Ask which trade-offs matter between per-device files and immutable batches. No format has been agreed. Discuss before coding. Update the [planned behaviour](specs/syncing-data/behaviour.md) and [implementation](specs/syncing-data/implementation.md) before implementation. Those specs govern the work.

## Where things stand

- [#25](https://github.com/gravitas-tauri/eidetic-pedantry/issues/25) covers the feasibility prototype, provider-independent interface and Google Drive adapter. [#61](https://github.com/gravitas-tauri/eidetic-pedantry/issues/61) covers the user-facing connection and last-synced experience. Leave issues intact.
- Branch `feature/25-fd-20-sync-interface-and-google-drive-adapter`, parent HEAD `9b060b1`. Both sync specs have uncommitted edits recording the accepted reconnection compromise. Keep them. No production sync code yet. Ignore the unrelated untracked .DS_Store.
- [Prototype submodule](../modules/eidetic-pedantry-drive-prototype/README.md) on main at `e93b026`, clean. Initialise with `git submodule update --init` after a fresh checkout. Commit and push prototype changes there first, then update the parent reference.
- [Live experiment](https://gravitas-tauri.github.io/eidetic-pedantry-drive-prototype/) deploys from the submodule repository's main branch, /docs. Shared Pages origin. Synthetic data only.
- Google project `gt-eidetic-drive-prototype` uses personal Gmail ADC, no organisation or billing. Terraform created the project and enabled Drive. A second plan showed no changes. Preserve ignored local state under the submodule's terraform directory before removing this worktree. Never commit state or credentials. [Manual OAuth settings](../modules/eidetic-pedantry-drive-prototype/terraform/oauth.md) cover the gaps in the provider. No need to reprovision.

## Evidence and accepted compromise

The installed iPhone Home Screen PWA connected, wrote and verified a sample, read it back and forgot in-memory access. Switching apps retained access. Automatic authorisation showed “Popup blocked”. With popup blocking enabled, Reconnect worked after simulated expiry, reopening and an overnight break. Both simulated tests passed with `node --test smoke.mjs` from the submodule. No guarantee of silent renewal or of skipping consent.

Use serverless Google Identity Services with in-memory tokens and only `drive.appdata`. The prototype deliberately tests automatic popups. Production must never attempt them. Pause discreetly on lost access, keep pending work, offer **Reconnect** and resume automatically after confirming the same account. No interruptions during study. Remaining device checks include natural expiry, offline recovery, cancellation, revoked consent, multiple accounts and cross-device reads on iPad.

## Agreed behaviour

- Optional and local-first. Save each review immediately. Exchange on launch, foreground, reconnecting to the network, **Sync now**, session completion and early end. Outside study, wait 30 seconds after edits with a five-minute ceiling during continuous editing. No idle polling. Coalesce triggers and preserve the active queue.
- Include all personal history, saved filters and learning objectives, settings history and saved lexemes. Exclude published lexicon, caches, credentials and drafts. Storage cost is not a reason to omit personal data.
- Reuse [restore](specs/restore-backup/behaviour.md) validation and reconciliation where possible. Inspect `src/core/restore/index.ts` and `src/infra/importExport/json.ts`. Deduplicate identical event IDs, reject differing contents for one ID, validate combined replay and preserve independent edits. Resolve concurrent settings choices once. Keep newer saved lexemes.
- Never infer an empty catalogue from unreadable or missing established history. Preserve completed writes across interruptions. Advance last success only for confirmed exchange. Local purge disconnects and requires confirmation before rejoining. Block repaired histories pending a safe protocol.

## Options still open

| Drive layout | Main trade-off |
| --- | --- |
| Single shared JSON file | Straightforward backup reuse, full transfers and risk of lost concurrent writes. Verify conditional writes and simultaneous first creation before relying on them. |
| One file per installation | Simple ownership for a handful of devices. Compare full known history with origin-only changes. Address multiple tabs, reinstallations and abandoned files. |
| Immutable batches | Concurrent publishing without replacement and small transfers. Requires stable IDs, retry handling, discovery and tracking. File count grows with each upload. |
| Batches plus snapshots | Faster bootstrap by including a complete history and exact batch coverage. More validation and coordination. |

The suggested direction is immutable batches, listing files initially and adding snapshots when bootstrap costs justify them. Keep the Drive Changes API as a later optimisation. No automatic compaction or remote deletion. Consider one active catalogue ID per account with separate snapshots and batches. These are proposals only.

## Next decisions and verification

1. Compare realistic transfer sizes, request counts and replacement-device startup costs. Ten uploads per day means roughly 3,650 batches per year. Decide whether per-device files suffice.
2. Define account binding within the narrow scope, catalogue discovery, simultaneous first connection, missing data and fresh-start versus rejoin after purge. Reconcile the [repair](specs/repair-local-data/behaviour.md) and [purge](specs/purge-local-data/behaviour.md) boundaries.
3. Specify record and batch identity, versions, ordering, missing dependencies, duplicate uploads after lost responses and validation before publication. A delta may need earlier history for replay. Define a completion boundary that handles a concurrent publication. Upload acknowledgement alone cannot prove convergence.
4. Keep Google-specific IDs, OAuth and pagination in infrastructure. Design the core storage interface around the chosen protocol. Exercise two writers, interrupted local and remote commits, stale reads, quota errors, malformed data, repeated retries and eventual convergence with a fake adapter before real Drive tests.
