# Syncing data between devices

Status: planned. [Behaviour](behaviour.md).

## Google authorisation and reconnection

For R1 and R4, use the Google Identity Services browser token model with in-memory access tokens and no backend.
Start authorisation directly from a user gesture. Automatic triggers never request a popup.
Treat absent, expired or rejected credentials as paused access. Distinguish network errors from loss of authorisation.
Verify the connected account before resuming pending transfers. Test examples 21–22 including cancellation and account mismatch.

In the installed iPhone prototype, switching apps retained access. Automatic authorisation encountered popup blocking.
Manual reconnection worked after simulated expiry, relaunch and an overnight break.
These observations support a manual fallback. They do not establish unattended renewal or guarantee that Google skips consent.

## Device verification

For R1, use the [standalone prototype](../../../modules/eidetic-pedantry-drive-prototype/README.md) with a test account and synthetic data only, after agreement on Google configuration and network access.
Use an HTTPS test origin registered with Google. Test Safari as a baseline, then launch separately from the iPhone and iPad Home Screens, authorise only `drive.appdata`, return to the installed app and verify access there by writing and reading a disposable sample.
Repeat with refusal, cancellation, interrupted return, relaunch and expired access.
Verify the originating standalone app can read the sample after closing any browser window. Test a repeat exchange after access expires and confirm local work survives cancellation.
Record iOS or iPadOS version, launch context and outcomes without credentials.
A browser-only result leaves the design open.

## Boundaries and verification

- R1–R4. Core defines a provider-independent [**port**](../../glossary.md#port) for reading a versioned history and publishing against the observed version. Infrastructure owns the Drive [**adapter**](../../glossary.md#adapter) and authorisation. App wiring supplies it. Keep Google dependencies outside local startup.
- R2–R3. Reuse validation, replay, settings history resolution and [**saved lexeme**](../../glossary.md#saved-lexeme) merging from [restore design](../restore-backup/implementation.md). Test examples 3–7 and 13–15 with synthetic histories. Full replay costs grow with total history.
- R4. Use a controlled clock and simulated lifecycle signals for examples 16–20. Verify resume and reconnection on installed devices.
- R4. Test examples 2 and 8–10 with two writers and injected failures before and after each commit. Verify stale-write protection including simultaneous first creation on Drive before settling on a storage layout. Separate stores cannot commit atomically together.
- R1, R5. Verify examples 1, 11 and 12 across reloads. Resolve durable repair detection and purge coordination before enabling real data exchange. Reconcile both administrative specs and update setup documentation before release.
