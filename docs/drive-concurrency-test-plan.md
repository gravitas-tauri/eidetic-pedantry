# FD-20 — Concurrent Drive writes

Proposed experiment for [sync R3 and R4](specs/syncing-data/behaviour.md). Run in the [standalone prototype](https://github.com/gravitas-tauri/eidetic-pedantry-drive-prototype/tree/e93b026), with synthetic data only. No storage layout has been selected.

## Question

Can two installations safely publish a complete history to one Drive file, including when both come online together? The critical interval starts when a writer reads a history and ends when Drive commits its replacement. Even requests seconds apart can lose an update.

Use one HTTPS browser page and one authorised test account. Two independent writers can use the same in-memory token. Drive sees two requests to the same file. Each writer must keep its own immutable read result, pending event and proposed body. Neither can see the other's state except through Drive. Bypass any local sync lock in this experiment only.

## Harness

1. Add a separate, manually started test to the prototype's `docs/app.js`. Use the existing interactive connection, disable continuity checks and use only `drive.appdata`. Stop on expiry and repeat an interrupted case with fresh fixtures after manual reconnection.
2. Give each case a unique run ID. Create disposable JSON files under a dedicated name prefix in `appDataFolder` using the existing multipart upload. Track returned file IDs. Never select the latest general sample, modify existing data or delete files automatically.
3. Use a simple ordered list of synthetic event IDs. Start with `["A","B","C"]` (ABC). Writer 1 adds D and writer 2 adds E. Freeze both proposals (ABCD and ABCE) before releasing either writer. Expected union is ABCDE, each ID once. This isolates publication from application replay.
4. Read by file ID with [files.get](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get) and `alt=media`, bypassing browser cache. Inspect the response for a browser-readable strong ETag tied to that body. Record Drive's metadata version separately for diagnosis. Never substitute a version number for an ETag or attach a later metadata validator to an older body.
5. Replace content with [files.update](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/update) using `PATCH /upload/drive/v3/files/{fileId}?uploadType=media` and JSON. For guarded writes send the exact quoted validator in [If-Match](https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1). This is a hypothesis to test. Drive's REST reference does not establish this guarantee. Capture status and headers before the prototype's generic error handling.
6. Record browser, OS, launch context, case, run ID, writer, relative read/send/response times, validator labels, versions, HTTP status, returned file aliases and fresh readback. Keep tokens, request headers and personal identifiers out of results. Record CORS failures separately from server rejections.

## Cases

Use a fresh baseline for each independent trial. Verify with a third, uncached reader. Keep both local pending events until confirmed. Stop on unexpected authorisation, quota or transport failures and mark the trial inconclusive.

| Case | Procedure | Required observation |
| --- | --- | --- |
| 1. Unguarded control | Both read ABC. Write ABCD without a condition, await success and verify ABCD. Then send the already prepared ABCE without a condition. | If both succeed and only ABCE remains, the harness has reproduced a lost update. Record any other behaviour before interpreting guarded trials. |
| 2. Guard support | Read ABC. Try a deliberately wrong strong validator, then the correct one with the same ABCD body. | Wrong validator rejected with unchanged ABC. Correct one accepted and ABCD visible. If the browser cannot obtain or send a usable validator, stop guarded trials. |
| 3. Forced stale write | Both read ABC with the same validator. Commit ABCD and confirm it through a fresh read. Send ABCE with the original validator. Repeat with writers reversed. | Stale request rejected with a specific precondition failure (expected HTTP 412). Winner's content survives. A timeout or generic error proves nothing. |
| 4. Overlapping requests | Prepare both guarded requests, release together as below. Run ten fresh trials alternating dispatch order. | Exactly one accepted and one precondition failure per completed trial. Verify the winner before retry. Two accepted divergent writes fail the design. |
| 5. Merge and retry | After each conflict in cases 3–4, the losing writer reads the winner, merges its pending event and retries with the new validator. Both writers fetch again. | Drive and both writers have ABCDE. A further sync makes no change. On another conflict refresh again, with a bounded retry count and pending work retained. |
| 6. Lost acknowledgement | Let the harness receive a successful guarded ABCD write but hide the response from writer 1. Writer 2 reads ABCD and publishes ABCDE. Writer 1 resumes with uncertain status. | Writer 1 rereads, recognises D and preserves E. No duplicate D or stale replacement. This simulates a lost response after commit. |
| 7. Simultaneous first creation | Use a fresh shared name. Both writers finish listing an empty test namespace before either creates a file. Release two multipart creates with the same name and different proposals. List all pages, inspect both returned IDs and read every match. Repeat with the second create deliberately delayed until the first succeeds. | Record whether two distinct files exist. Both contributions must remain discoverable. Never choose by name, newest timestamp or first result. A single observed file alone cannot prove uniqueness. |

### Release both writers from one page

Prepare the two request objects completely before this point. Each call starts its own fetch before either response is awaited.

```js
const [left, right] = await Promise.allSettled([
  fetch(requestD),
  fetch(requestE),
])
```

Check each response status explicitly. HTTP failures can fulfil a fetch promise. Use the browser network waterfall to inspect overlap. Browser scheduling, preflight and server processing can serialise the requests. Exact simultaneous execution inside Drive cannot be forced or inferred from client clocks. Case 3 is the reproducible correctness test even if every request is serialised.

### Device and window checks

- Repeat the guarded stale case from the installed iPhone to check browser access to the validator. For a two-device confirmation, open the same run on both devices, wait for both to display the same baseline and validator, then release one and hold the other until the first commits. Reverse roles. No clock synchronisation or second account is needed.
- Separately, when integrating, hold the installation's sync lock in window 1. Trigger sync in window 2 sharing its IndexedDB. Window 2 should abort immediately without a Drive request, pending-data change or success timestamp. Local reviews remain usable. After release, manual sync works. No queued retry required.

## Decision

A shared file remains a candidate only if guarded replacement works reliably on the target browser and simultaneous first creation has a safe discovery and reconciliation rule. Record the evidence and any undocumented dependency before choosing it. If two files can be created, test recovery from both before considering bootstrap solved. Never discard an established history.

If conditional writes are unavailable or ignored, test separate installation-owned files with the same fixtures. Each writer publishes its own proposal, enumerates all files and merges to ABCDE. Verify a fresh installation also reconstructs ABCDE and a delayed request cannot regress an installation's own history. Defer size optimisation and retain full history throughout these experiments.
