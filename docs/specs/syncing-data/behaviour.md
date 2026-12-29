# Syncing data between devices

Status: planned. [Implementation](implementation.md).

## Purpose

A person studies offline on an iPhone and a laptop and wants both devices to keep the work done on each.
[**Sync**](../../glossary.md#sync) is optional.
These rules cover automatic and manual exchanges with Google Drive.
The controls for first connecting and displaying the last successful exchange are a separate design.

## Inputs and scope

The phone has [**events**](../../glossary.md#event) A and B.
Drive has A and C from the laptop.
After a successful exchange the phone and Drive have A, B and C.
The laptop receives B on its next **sync**.

### R1 — Permission and destination

- Before the person enables **sync**, the app makes no Drive contact and shows no sign-in prompt.
- Capture and study work without Google access, including offline.
- The person authorises one Google account and access only to the app’s hidden [**appDataFolder**](../../glossary.md#appdatafolder) in Drive.
- Sign-in alone transfers no learning data.
- Cancellation, refusal, expired permission or a different account stops the exchange before further transfers.
- If access expires, is revoked or is missing after relaunch, show “Sync paused” with **Reconnect**. Keep pending changes locally and leave the last successful exchange unchanged.
- Only selecting **Reconnect** opens Google again. Google may ask for sign-in or fresh consent. Cancelling leaves **sync** paused.
- Once the same account grants access again, automatically resume the exchange under R2–R4, including changes saved during the pause.
- A different account requires a separate decision to connect. The app never retries against it automatically.

### R2 — What travels

- Exchange the complete [**event log**](../../glossary.md#event-log), including changes to [**saved filters**](../../glossary.md#saved-filter) and their [**learning objectives**](../../glossary.md#learning-objective), deletions, [**reviews**](../../glossary.md#review) and [link decisions](../linking-notes-to-lexemes/behaviour.md).
- Rebuild [**cards**](../../glossary.md#card) and their schedules from history.
- Include all settings and their full history. Apply the [settings conflict rules](../restore-backup/behaviour.md#e5b-choose-between-independent-settings) before writing either side.
- Combine independent changes to different settings. For incompatible concurrent choices on one setting, ask the person to choose. Preserve both histories and record the resolution so the next exchange does not ask again. Cancelling leaves both sides untouched.
- Include [**saved lexemes**](../../glossary.md#saved-lexeme) so linked entries work offline. Fill missing copies and keep the newer version on both devices.
- Exclude the published [**lexicon**](../../glossary.md#lexicon), caches, unsaved drafts and device credentials. These are outside the person's saved history.
- For a confirmed first connection, an empty side contributes nothing. Two empty sides succeed without creating learning data.
- An unreadable or unexpectedly missing established Drive history blocks the exchange. Never interpret it as permission to start over.

### R3 — Preserve both histories

- Validate each history and their combination before writing either side, using the replay rules for [**restore**](../restore-backup/behaviour.md).
- Count identical copies of an **event** ID once. Keep distinct IDs even at the same time.
- Stop without writing on different contents for one ID, unsupported data or failed replay. Report which history or combination needs attention.
- Never discard a concurrent edit to make the histories fit.

### R4 — Timing, completion and interruption

- With **sync** enabled, online and authorised, exchange on opening the app, returning to the foreground, regaining connectivity or selecting **Sync now**. Check for remote changes even with no local edits.
- Save every **review** locally immediately. Batch **reviews** until [**session**](../../glossary.md#session) completion or **End session**. Start an exchange as soon as the last local write finishes, without delaying the summary.
- Outside a **session**, exchange 30 seconds after the last local change. During continuous editing, exchange at most 5 minutes after the first pending change.
- A trigger during a **session** includes committed work so far. Keep the active [**queue**](../../glossary.md#queue) stable and never interrupt study for sign-in or conflict resolution.
- Skip periodic checks while idle. After an unexpected close, the next opening includes all locally committed work.
- Combine overlapping triggers. Run one follow-up exchange for changes committed during a transfer and still pending at its end.

- Success means both sides have confirmed the same merged history at the exchange boundary. Later edits follow the timing rules above.
- A second request on the same device during an exchange starts no extra transfer.
- A concurrent change invalidates a pending replacement. Read again and merge or stop with a retryable result.
- Offline, quota exhaustion, cancellation or lost confirmation leaves the last success unchanged. Explain whether to reconnect, free space or retry.
- Each completed write survives interruption. A lost response can mean Drive already has the data. Retry reads both sides again and applies R3.
- Never roll back local work. Offline changes wait for connectivity or the next online opening. Pause on permission or conflict problems until the person resolves them.

### R5 — Administrative removal

- [Purge](../purge-local-data/behaviour.md) affects only this device. It ends its connection. Reconnecting to existing data requires explicit confirmation that the history will return.
- Block **sync** of a [repaired history](../repair-local-data/behaviour.md) until devices can agree which removals and corrections to honour. Explain that an ordinary merge could undo the repair.

## Decisions

- Keep [**backup**](../../glossary.md#backup) independent. An exchange propagates edits and deletions and offers no point-in-time recovery.
- The installed iPhone [**PWA**](../../glossary.md#pwa) can block automatic Google windows. A deliberate tap to reconnect keeps study uninterrupted and allows the app to run without an authorisation server.

## Acceptance examples

| # | Rules | Given | Expected |
| --- | --- | --- | --- |
| 1 | R1 | Study offline without an account | Work persists locally, no sign-in request |
| 2 | R1, R4 | Decline access, cancel, lose permission or return with another account | Stop, no further transfer or success update |
| 3 | R2 | First connection with zero, one or two empty histories | Both keep the union, including an empty union |
| 4 | R2 | Drive history disappears or cannot be read | Stop before upload, keep local history |
| 5 | R2, R3 | A+B and A+C above, B and C simultaneous **reviews** | Three **events**, both **reviews** count, settings histories also converge |
| 6 | R2 | A linked entry exists only on the phone | Laptop receives the decision and **saved lexeme** for offline use |
| 7 | R3 | Conflicting A, unknown format, invalid source or invalid combination | Identify the problem, neither side written |
| 8 | R4 | Request twice while laptop adds D on Drive | One exchange, preserve D, remerge or report retry |
| 9 | R4 | Drive accepts B then connection drops | Success unconfirmed, retry keeps one B |
| 10 | R4 | Offline before starting or storage fills during a write | No partial local history, preserve completed writes, explain recovery |
| 11 | R5 | Purge phone then decline reconnection | Phone stays empty, Drive untouched |
| 12 | R5 | Phone repair removes B still present on Drive | Block exchange before B can return |
| 13 | R2 | Phone saves a **saved filter** for two **learning objectives**, laptop changes a setting | Both receive the selection and setting with history |
| 14 | R2 | Devices independently choose different themes | Cancel writes nothing. Choosing one preserves both histories and resolves the conflict once |
| 15 | R2 | Laptop has a newer **saved lexeme** | Both keep the newer copy |
| 16 | R1, R4 | Connected device opens, resumes or reconnects without edits | Fetch remote changes. Simultaneous triggers share one transfer |
| 17 | R4 | Complete 20 **reviews** or end after 3 | Save each locally, start one exchange at the summary with all 20 or 3 |
| 18 | R4 | Close offline after 3 **reviews** | All 3 transfer on next online opening |
| 19 | R4 | Edit at 0 and 20 seconds, then stop | Exchange at 50 seconds. Continuous edits trigger by minute 5. No idle polling |
| 20 | R4 | Select **Sync now** mid-**session**, finish during transfer | Preserve the **queue**, send remaining work in one follow-up |
| 21 | R1, R4 | Access expires during study with 12 pending changes | No popup. Study continues. Ending study leaves all changes pending and **Reconnect** available |
| 22 | R1, R4 | Reopen overnight without access, cancel **Reconnect**, then reconnect to the same account | Cancellation preserves pending work. Reconnection starts one exchange without **Sync now** |

## Open questions

- Should reconnection after purge offer a fresh collection? Offer only confirmed rejoining or staying offline until separate collections have clear ownership.
