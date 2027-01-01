# Drive sync implementation plan

[#25](https://github.com/gravitas-tauri/eidetic-pedantry/issues/25) covers the interface and Drive implementation. [#61](https://github.com/gravitas-tauri/eidetic-pedantry/issues/61) covers connection and last-success controls. The planned [behaviour](specs/syncing-data/behaviour.md) and [implementation](specs/syncing-data/implementation.md) govern every change.

## Starting point

The installed iPhone recovered access manually after three days. Automatic windows were blocked. The [concurrency experiment](drive-concurrency-test-plan.md) reproduced a lost update, accepted an invalid conditional header and returned two independent same-name files in both creation trials. Guarded trials 3–6 were skipped. Use complete histories per installation. Do all development and testing in the main application repository. The prototype at `aff1176` is reference material only.

Before starting a cycle, land the planning branch separately through its agreed review process, including the specs, this plan, experiment record and prototype pointer. Preserve the existing staged and unstaged work. Confirm these documents exist on `origin/main` and the working tree meets the cycle’s clean-start rule. A new cycle based on main cannot see unmerged planning work.

## One change per context

Run each numbered row separately, in order, using the full [development cycle](development/dev-cycle.md). Each starts from updated main and ends with its own checks, PR, merge and local report. This document requests no execution by itself. Use a fresh context for each row. Read the indicated rules and examples, the matching implementation section and the code under change. Let the cycle supply its required checks and stop conditions. Record unresolved device checks in the report. A merge to main triggers GitHub Pages deployment. The cycle does not verify deployment or an installed device.

Example request for a future turn

> Use @docs/development/dev-cycle.md for step 01 only in @docs/temporary-sync-plan.md. Work in the main app. Stop after the cycle report.

Keep incomplete functionality inaccessible to normal users. Keep both sync specs planned until the full behaviour is verified. For each change, update affected specs first if the design needs refinement. Preserve local-only startup and existing backup formats throughout. Avoid closing either issue on a partial PR.

## History and storage

| Step | One cycle | Focused evidence |
| --- | --- | --- |
| 01 | Define the provider-independent port and fault-injectable in-memory implementation in tests. R1, R6 | Two owners create same-name copies. Enumeration returns both. Cross-owner replacement fails |
| 02 | Add the versioned envelope codec and canonical payload ordering. R2, R3 | Example 24. Object key order and input order yield identical bytes. Reject unsupported formats |
| 03 | Combine and replay multiple event logs using existing restore checks. R3 | Examples 5, 7, 23, 32. Permute three sources, reject invalid replay and test divergent edits and a resolution referencing every competing edit |
| 04 | Merge saved lexemes and opaque settings. R2, R3 | Examples 6, 15, 27. Test newest version, ties and conflicting unknown keys |
| 05 | Reconcile all settings histories and persistable decisions in a pure merge plan. R2 | Examples 13–14, 24. Cancel without writes and reuse a resolution on retry |
| 06 | Add local installation identity and account-scoped exchange records to IndexedDB. R1, R6 | Upgrade populated storage, reopen in two windows and verify portable backups exclude all connection metadata |
| 07 | Add consistent local capture and conditional atomic commit of additions and pending work. R3, R4 | Examples 9–10, 20. Inject intervening edits and quota failure. Preserve every local review |

## Exchange with a fake provider

| Step | One cycle | Focused evidence |
| --- | --- | --- |
| 08 | Discover all copies and validate the observed revisions and history continuity. R2, R6 | Examples 3–4, 28. Include retired copies, stale reads and missing records. Start with full reads |
| 09 | Publish the merged history to the owned target and verify by readback and final enumeration. R4, R6 | Examples 8, 23–24, 31. Two writers and a fresh reader converge. No rewrite on repeat |
| 10 | Recover pending operations after uncertain creation or replacement. R4, R6 | Examples 9–10, 26. Deliver an old request after newer work. Repeat after process restart |
| 11 | Add non-waiting cross-window exclusion and local generation checks. R4 | Example 25. Two windows, busy result, immediate local save and release after failure |
| 12 | Coordinate [purge](specs/purge-local-data/behaviour.md) and connection reset. Update both purge specs. R5 | Examples 11, 29–30. Failed removal preserves data. Late callbacks cannot refill an empty store |
| 13 | Update both [repair specs](specs/repair-local-data/behaviour.md) and implement a durable repair block. R5 | Example 12. Check old and new stores after reload. Resolve missing repair provenance before enabling exchange |

## Drive and application wiring

| Step | One cycle | Focused evidence |
| --- | --- | --- |
| 14 | Implement lazy Google authorisation and account verification behind an injected interface. R1 | Examples 1–2, 21–22. Mock expiry, cancellation and account mismatch. Document main-app configuration and test with synthetic data |
| 15 | Implement Drive enumeration and version-checked reads in infrastructure. R2, R6 | Examples 4, 28. Paginate, filter unrelated samples, reject incomplete lists and unstable reads |
| 16 | Implement owned Drive creates, updates and error classification. R4, R6 | Examples 9–10, 23, 26. Run the same provider contract tests with mocked HTTP. Check lost responses and quota errors |
| 17 | Implement lifecycle triggers, timers and coalescing behind injected signals. R4 | Examples 16–20. Controlled clock, foreground, reconnect, early end, no idle polling and one follow-up |
| 18 | Wire the main app services in a test configuration with synthetic histories only. R1–R6 | Exercise the built PWA with simulated Drive and two independent stores. Document the installed-device procedure and required configuration |

Before connecting personal data, verify the main app’s registered HTTPS origin and ability to distinguish accounts using only `drive.appdata`. Use a disposable account and isolated test namespace. Record actual outcomes separately from mocks. If the identity check fails, keep transfers disabled and seek a decision on permissions. Never reuse the prototype’s hidden samples as learning data.

## Controls

| Step | One cycle | Focused evidence |
| --- | --- | --- |
| 19 | Specify and implement the connection, confirmation, paused state and Reconnect controls for #61 behind the test configuration. R1, R5 | Examples 1–3, 11, 21–22, 29. Verify cancellation, focus and wrong-account handling |
| 20 | Add Sync now, last confirmed time, busy and failure feedback. R4 | Examples 8–10, 20, 25. An uncertain transfer leaves the timestamp unchanged |
| 21 | Connect settings and note resolution outside study. R2, R4 | Examples 14, 17, 20–21, 32. Compare, combine and confirm divergent versions. Recheck stale choices. Preserve the queue and pending work across cancellation |

## Resolve sync issues before release

Use the linked local issue descriptions for the original cases. Settle open choices in the affected specs before implementation. Step 26 depends on step 25.

| Step | One cycle | Focused evidence |
| --- | --- | --- |
| 22 | [#206 BUG-14](issues/archive/BUG-14-edit-after-identical-edits.md) Prevent false conflicts after identical offline note edits. R3 | Combine identical corrections, then edit again and sync without a prompt. A deliberate reversion competing with a different edit still needs a choice |
| 23 | [#207 BUG-15](issues/archive/BUG-15-reconcile-deletions-between-devices.md) Reconcile note deletions in sync and backup restore. R3 | Cover two deletions, deletion alongside a review and deletion competing with an edit. Preserve review history and verify the next sync succeeds after resolution |
| 24 | [#208 BUG-16](issues/archive/BUG-16-sync-changed-card-visibility.md) Reconcile card visibility changes and conflicting saved lexemes for words removed from the lexicon. R2, R3 | Suspend, sync and reactivate a card. Bury and suspend the same card independently. Verify both devices converge even when they saved different contents at the same lexicon version |
| 25 | [#209 UC-45](issues/archive/UC-45-name-every-new-deck.md) Require a name and assign a unique ID to every new deck, including during first capture and import | Check distinct IDs across devices. Allow “Default” under ordinary naming rules. Rename and restore an existing Default deck with its ID and history intact. Allow deletion only when empty |
| 26 | [#210 BUG-17](issues/archive/BUG-17-reconcile-deck-changes-between-devices.md) Reconcile independent deck changes automatically in sync and backup restore. R3 | Number duplicate names, retain deleted decks only when populated and separate legacy Default decks with different languages. Preserve independent field changes, take the later change to the same field and verify both devices retain all notes, cards and reviews |

## Release and removal

| Step | One cycle | Focused evidence |
| --- | --- | --- |
| 27 | Complete release wiring, setup and recovery documentation after the device checks below pass. Reconcile all examples and mark matching specs current | Run the built main app online and offline. Verify opt-in, no account on local startup and clean upgrade from a populated store |
| 28 | **Remove the POC submodule last.** Remove its gitlink and matching `.gitmodules` entry, drop the prototype exclusions from Vitest and ESLint, retire obsolete experiment instructions and fix references. Retain the findings in the sync design | Check a fresh checkout, build and test without submodule initialisation. Confirm no dependency on the prototype remains |

Before step 27, run the main app test build on installed iPhone and iPad. Record OS, launch context and results without secrets. Exercise two-device first publication, recovery by a fresh store, offline edits, natural expiry, refusal, revoked consent, manual recovery and a different account. Confirm no automatic popup and no regression of local study. Resolve failures in separate focused cycles before release.

Before step 28, verify the prototype has no uncommitted work and preserve any ignored Terraform state securely outside the checkout. Never commit state or credentials. Removing the submodule leaves the separate GitHub repository, Pages site, Google project, OAuth configuration and remote data intact.
