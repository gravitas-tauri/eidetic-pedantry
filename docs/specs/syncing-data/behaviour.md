# Syncing data between devices

Status: planned. [Implementation](implementation.md).

## Purpose

A person studies offline on an iPhone and a laptop and wants both devices to keep the work done on each.
[**Sync**](../../glossary.md#sync) is optional.
These rules cover connecting a device and automatic and manual exchanges with Google Drive.
They also cover the controls for connecting, requesting an exchange and seeing the last successful one.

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
- Include all settings and their full history. Apply the [settings conflict rules](../restore-backup/behaviour.md#combining-rules) before writing either side.
- Combine independent changes to different settings. For incompatible concurrent choices on one setting, ask the person to choose. Preserve both histories and record the resolution so the next exchange does not ask again. Cancelling leaves both sides untouched.
- Include every [**suspension**](../../glossary.md#suspend), [**burial**](../../glossary.md#bury) and reactivation of a **card**, with its time. If devices change the same **card** independently, never ask.
  - **Suspending** wins over **burying**, whichever came first, as it does on one device. Otherwise the later change wins.
  - With three or more competing changes, apply them in order of time under the same rule.
  - A state saved without a time gives way to any recorded change. If no device has a recorded change, a **suspension** wins, then the **burial** that ends last.
- Include [**saved lexemes**](../../glossary.md#saved-lexeme) so linked entries work offline. Fill missing copies and keep the newer version on both devices.
- Exclude the published [**lexicon**](../../glossary.md#lexicon), caches, unsaved drafts and device credentials. These are outside the person's saved history.
- For a confirmed first connection, an empty side contributes nothing. Two empty sides succeed without creating learning data.
- An unreadable or unexpectedly missing established Drive history blocks the exchange. Never interpret it as permission to start over.

### R3 — Preserve every history

- Validate each history and their combination before writing either side, using the [replay rules](../restore-backup/behaviour.md) for [**restore**](../../glossary.md#restore).
- Count identical copies of an **event** ID once. Keep distinct IDs even at the same time.
- Stop without writing on different contents for one ID, unsupported data or failed replay. Report which history or combination needs attention.
- Never discard a concurrent edit to make the histories fit.
- If independent edits leave different versions of the same [**note**](../../glossary.md#note), pause before writing either side. Identify the **note** and explain that both versions need reconciliation. Preserve both originals. Automatic field merging is outside scope.
- If independent edits leave the same version of a **note**, combine them without asking.
  - Once combined on a device, a later edit or deletion there follows all of the identical edits, so none of them competes with it.
  - A version that differs still competes, even if it deliberately restores earlier wording.
- Outside study, show all competing versions together. Let the person edit a combined **note** and confirm it or cancel without writing. If a version changes before confirmation, show the updated choices again. On confirmation, keep the originals in history and resume the exchange with the agreed version.
- If two devices deleted the same **note**, or one deleted it and the other only used it, combine them without asking. The **note** stays deleted and its **reviews** stay in history, under the [deletion rules](../event-log/behaviour.md#r1--keep-earlier-actions).
- If one device deleted a **note** and another changed its contents, pause as for different versions. The person keeps the **note**, with its **cards**, schedules and **reviews**, or keeps it deleted. Record that decision once, so no device asks again.
- If every version of such a **note** belongs to a deleted [**deck**](../../glossary.md#deck), keeping the **note** keeps the **deck** too.
- If devices change **decks** independently, combine them under the [rules for decks](../managing-decks/behaviour.md#changes-from-another-device) without asking.
- Given the same inputs and recorded decisions, every device produces the same ordered history regardless of discovery order or repeated exchanges.
- If equally recent copies of a **saved lexeme** differ and all say that the word has left the **lexicon**, keep the same one on every device without asking.
- Stop before writing if equally recent copies of a **saved lexeme** disagree in any other way or an unrecognised setting has incompatible values. Identify the conflict without choosing the local copy.

### R4 — Timing, completion and interruption

- With **sync** enabled, online and authorised, exchange on opening the app, returning to the foreground, regaining connectivity or selecting **Sync now**. Check for remote changes even with no local edits.
- Save every **review** locally immediately. Batch **reviews** until [**session**](../../glossary.md#session) completion or **End session**. Start an exchange as soon as the last local write finishes, without delaying the summary.
- Outside a **session**, exchange 30 seconds after the last local change. During continuous editing, exchange at most 5 minutes after the first pending change.
- A trigger during a **session** includes committed work so far. Keep the active [**queue**](../../glossary.md#queue) stable and never interrupt study for sign-in or conflict resolution.
- Skip periodic checks while idle. After an unexpected close, the next opening includes all locally committed work.
- Combine overlapping triggers in the same window. Run one follow-up exchange for changes committed during a transfer and still pending at its end.
  - During a **session**, leave those changes for its end, unless another trigger arrives after them.
  - Changes committed during the follow-up wait for the usual 30 seconds or 5 minutes, unless another trigger arrives after them.
- If another window sharing local storage is exchanging data, abandon the competing attempt immediately. A manual request reports that **sync** is already running. Local edits remain available. No automatic retry is required for the abandoned request.
- If the browser cannot keep windows from exchanging at the same time, never start an exchange. Explain that **sync** is unavailable in this browser. Local work is unaffected.
- Success confirms that this device and its Drive copy contain the same merged history through the checked exchange boundary. Other devices can still be offline or behind.
- When a change appears during final checks, include it and verify again or report an unconfirmed exchange. Changes after the checks travel on a subsequent exchange.
- Offline, quota exhaustion, cancellation or lost confirmation leaves the last success unchanged. Explain whether to reconnect, free space or retry.
- Each completed write survives interruption. A lost response can mean Drive already has the data. Retry reads both sides again and applies R3.
- Never roll back local work. Offline changes wait for connectivity or the next online opening. Pause on permission or conflict problems until the person resolves them.
  - While a conflict or other problem needs the person, local changes and the end of a **session** start no exchange. Opening, returning, reconnecting or **Sync now** checks again, because the problem can also be resolved on another device.
  - If the person returns, reconnects or selects **Sync now** during a transfer that then fails for lack of a connection or confirmation, try once more.
  - After any other unsuccessful exchange, keep the changes pending for the next trigger or local change.

### R5 — Administrative removal

- [**Purge local data**](../../glossary.md#purge-local-data) ends this device’s connection on [successful removal](../purge-local-data/behaviour.md). A late response cannot repopulate the device.
- When joining existing Drive data for the first time or after removal, confirm that its history will be added or stay disconnected. Starting a second collection in that account is outside scope.
  - Until the person confirms, neither download nor combine that history, and write nothing to either side.
  - Ask once for each connection. A later failure or relaunch does not ask again.
  - Declining leaves the device disconnected, with its local data and Drive unchanged.
  - An account with no history needs no confirmation. History that another device publishes there later arrives by ordinary **sync**.
- If removal fails, keep the connection and pending changes with the rest of the local data. The next exchange continues from them.
- Block **sync** of a [repaired history](../repair-local-data/behaviour.md) until devices can agree which removals and corrections to honour. Explain that an ordinary merge could undo the repair.
  - Make no Drive contact and leave both sides unchanged. Local work continues.
  - Keep the block across relaunches and for any later connection. Only removing the local data lifts it.
  - If a repair completes during an exchange, add nothing further to the local history. A change already sent can still reach Drive.
  - Other devices keep exchanging, including the copy this device published before the repair.

### R6 — Simultaneous and replacement devices

- Each installation publishes its own complete merged copy. Only its owner updates it. Drive history includes all copies for the connected account, including those from retired installations.
- Two devices can both start from A, B, C and publish D and E independently. Both contributions survive even if neither saw the other’s change before publishing.
- On the next successful exchange that sees both contributions, either device obtains A through E. A replacement device can recover the same history without the originals.
- Leave old copies intact. An unchanged exchange needs no rewrite. Keep the entire **review** history without summarising or discarding older **events**.

### R7 — Connection controls

- Settings has a **Sync** row. It says “Not connected”, “Choose whether to add existing history”, “Sync paused. Reconnect to continue.”, “Your devices disagree. Choose what to keep.” or when this device last synced. Selecting it opens the **Sync** dialog.
  - If the latest exchange did not finish, the row says so beside that time.
- On a disconnected device the dialog explains what **sync** does and where the data goes. Opening it contacts nobody.
  - **Continue** loads Google’s sign-in and then becomes **Choose Google account**, which opens Google.
  - These are two steps because Google has to load before the tap that opens its window, and nothing contacts Google before the person asks for it.
- On a paused device the dialog loads Google’s sign-in and offers **Reconnect**. It says that changes stay on this device until then.
- While Google’s window is open, the dialog says that it is waiting and ignores repeated requests. Cancel, Escape or leaving Settings abandons the request, so a later answer from Google is ignored.
- If connecting fails, say whether it was cancelled, permission was refused, the browser blocked the window, Google could not be reached or Google did not identify the account. Say that nothing was transferred, and allow another attempt in the same place.
- After a different account, say that this device is connected to another one and offer **Choose another account**. The connection stays as it was.
- If the account already has history, the dialog asks whether to add it under R5, with **Stay disconnected** and **Add history**.
  - Closing the dialog answers nothing. The question remains available from the row. After a relaunch it returns once the person reconnects, because only Google Drive shows whether there is history to add.
  - **Stay disconnected** closes the dialog and the row says “Not connected”.
  - If another window has already added the history, this device stays connected and the dialog says so.
- Once connected, the dialog offers **Sync now** and says whether this device is still exchanging.
  - **Sync now** stays available during an exchange and follows the rules for overlapping triggers in R4.
  - When the device is offline, say that changes stay on it and travel once it is back online. Contact nobody.
- The connected and paused dialogs show the date and time of the last successful exchange by any window of this device, or “Not synced yet”. It survives a relaunch. Only a confirmed exchange changes it.
- If the latest exchange did not finish, the dialog says why, what happened to the changes and what to do next. Distinguish at least:
  - Google Drive unreachable, out of space or unable to confirm the result
  - another window already exchanging
  - a browser that cannot run **sync** safely, and repaired local data
  - a missing, incomplete or unreadable copy in Google Drive
  - a conflict that the person cannot resolve here
  - a failure of this device’s own storage.
- If devices disagree about a setting or a **note** under R2 or R3, the dialog asks for every such decision together, in place of **Sync now**.
  - For a setting, show each complete value with the time it was chosen. Nothing is preselected.
  - For a **note**, show every version with the time it was changed and whether it is on this device. Always show the wording and meaning, and every other detail that differs.
  - Below the versions, offer the whole **note** for editing, starting from a version on this device. **Use this version** fills it from another one. A **deck** or grammar that differs is chosen from the versions. Leave out a deleted **deck**, unless every version is in one.
  - If a **note** was also deleted, show when, and whether that was on this device. Ask whether to keep the **note** or leave it deleted, with nothing preselected. Offer the **note** for editing only once the person keeps it. **Use this version** also keeps it.
  - **Save and sync** checks that every setting and every deleted **note** has a choice, and that every **note** to keep has wording and a meaning. Otherwise focus moves to the first problem.
  - If anything that was shown has changed, show the updated versions, say so and write nothing. Keep choices that still exist, and the **note** as the person edited or picked it. Checking again without a change leaves the form alone.
  - If the exchange does not start, or stops before the decisions are stored, move focus to the explanation above the versions and keep them for another attempt while the dialog stays open. If a new problem means that no choice can complete the exchange, explain that instead.
  - While saving, the dialog stays open until the decisions are stored or the exchange stops.
  - Otherwise **Cancel**, Escape or leaving Settings writes nothing. Confirm before discarding an edited **note**. The question remains available from the row, and after a relaunch it returns with the next exchange.
  - A chosen setting applies to this device as soon as it is stored, including the theme.
  - Once the decisions are stored, a later failure is explained like any other and does not ask again.
  - If another device or window resolves the conflict first, the question disappears with the next exchange that sees it.
- A later success in any window replaces that explanation the next time Settings or the dialog opens.
- Focus stays on the control just used while it remains. If it disappears, focus moves to the message that explains the result. Closing the dialog returns focus to the row.
- Screen readers announce the question, a pause and each result when they appear, even if focus does not move.
- Every other screen stays free of **sync** prompts. Study never shows one.

## Decisions

- Keep [**backup**](../../glossary.md#backup) independent. An exchange propagates edits and deletions and offers no point-in-time recovery.
- The installed iPhone [**PWA**](../../glossary.md#pwa) can block automatic Google windows. A deliberate tap to reconnect keeps study uninterrupted and allows the app to run without an authorisation server.
- Separate copies prevent one device overwriting work another device has just published. This trades extra storage and transfer time for recovery without a central coordinator.
- **Decks** are combined without asking, because every outcome keeps the **notes** and a name is easy to change.
- Hiding a **card** is easy to reverse, so a question about it would cost more than an occasional wrong guess.
- Once a word leaves the **lexicon**, no published entry can show which copy is right. Agreeing on one matters more than which it is.
- A joined device disconnects only by removing its local data. Disconnecting while keeping the data, and moving a device to another account, are deferred.

- A later edit records every identical edit it follows. Inferring this from matching wording while combining could mistake a deliberate return to earlier wording for an outdated copy. An edit made before the identical edits were combined therefore still needs a choice.
- Nothing is preselected for a deleted **note**, because either answer can surprise someone who did not read it. Deleting would discard the other person’s edit from use, and keeping would undo a deliberate deletion.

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
| 23 | R3, R6 | Two devices first publish ABCD and ABCE together | Both survive. A third device and both originals each recover ABCDE once they see both copies |
| 24 | R3, R6 | Three copies arrive in different orders, one twice | Identical resolved history with each **event** once. Repeating the exchange writes nothing |
| 25 | R4 | Another window sharing storage selects **Sync now** during a transfer | Report busy, no competing transfer, queued retry or success update. Local editing continues |
| 26 | R4, R6 | An update times out, a later exchange adds F, then the old upload lands | F survives. Rechecking includes each change once |
| 27 | R3 | Equal-version **saved lexemes** differ for a word still in the **lexicon**, or only one says that it has left, or an unknown setting disagrees | Explain the conflict. No write |
| 28 | R2, R6 | One of three known copies disappears or loses earlier **events** | Stop even if the remaining copies look complete |
| 29 | R5, R6 | After removal, confirm joining the account again | Recover all histories under a new installation. Preserve old copies |
| 30 | R4, R5 | Removal completes in any window while an old response is outstanding | Stay empty and disconnected on reload. The old exchange sends nothing further |
| 31 | R4, R6 | Peer publishes during final checks | Reconcile again or leave success unchanged. A later exchange includes both contributions |
| 32 | R3 | From the same **note**, the phone changes the wording and the laptop changes the translation offline | In either order pause before writing, identify the **note** and retain both edits. Cancel writes nothing. Confirm combined wording and translation to resume. Both devices converge without asking again |
| 33 | R5 | Removal fails with changes pending | Keep the data, connection and pending changes. The next exchange sends them |
| 34 | R5 | After the repair in example 12, relaunch, disconnect and connect again | Still blocked, with no Drive contact |
| 35 | R4, R5 | A repair removes B while an exchange waits for a response | B stays removed. Report the repair or an unconfirmed exchange, never success |
| 36 | R1, R7 | Open the **Sync** dialog on a disconnected device, then close it | No contact with Google. Focus returns to the row, which says “Not connected” |
| 37 | R1, R7 | Cancel Google’s window, or close the dialog while it is open | Explain the cancellation or close. Nothing connected or transferred, and a late answer changes nothing |
| 38 | R1, R7 | Reconnect with another account, then choose the original one | Name the problem without transferring anything. The second attempt resumes the exchange |
| 39 | R5, R7 | Close the question about existing history, reopen it and choose **Stay disconnected** | The question returns unanswered. Declining leaves local data and Drive unchanged |
| 40 | R5, R7 | The connection drops while the question is open | The question stays. Adding the history later still works |
| 41 | R1, R7 | Google cannot be reached when the dialog opens on a paused device | Explain it and offer another attempt. Changes stay pending |
| 42 | R4, R7 | Select **Sync now** on a connected device, then relaunch | Show progress, then the new time. The same time is shown after the relaunch |
| 43 | R4, R7 | The response to an upload is lost after an earlier success | Say that the result is unconfirmed and to sync again. The earlier time stays |
| 44 | R4, R7 | Select **Sync now** offline, or while Google storage is full | Explain the cause and that changes stay on this device. The time stays |
| 45 | R4, R7 | Another window is exchanging when **Sync now** is selected, and later succeeds | Say that another window is syncing. Reopening the dialog shows its time and no failure |
| 46 | R2, R3, R7 | The phone and laptop disagree about the theme and about one **note** | One dialog asks for both. **Save and sync** stores both decisions together and neither device asks again |
| 47 | R3, R7 | The laptop publishes another version of the **note** while the phone’s dialog is open, then the phone confirms | Nothing is written. Show all the versions, say that they changed and keep the phone’s edited text |
| 48 | R4, R7 | Confirm decisions offline, or lose access first | Nothing is written. The decisions stay in the dialog and can be confirmed again after reconnecting |
| 49 | R3, R7 | Edit a combined **note**, then press Escape | Ask before discarding. Keeping it returns to the edited text. Discarding writes nothing and the row still asks |
| 50 | R4, R7 | A conflict is found during a **session** | Study shows nothing and keeps its **queue**. **Reviews** are saved and stay pending. Settings asks afterwards |
| 51 | R3, R7 | The phone deletes a **note** and the laptop changes its meaning | Ask whether to keep it, with nothing chosen. Cancel writes nothing and the question stays in Settings. Keeping it restores the new meaning with its **cards**, schedules and **reviews** on both devices. Leaving it deleted removes it from both. Neither asks again |
| 52 | R3 | The phone and laptop both correct “bonjor” to “bonjour” offline and combine. The phone then changes the meaning | The next exchange asks nothing. Both devices have “bonjour” with the new meaning and keep every edit in history |
| 53 | R3 | The phone changes “bonjour” to “salut” and back while the laptop changes it to “coucou” | Pause before writing and show “bonjour” and “coucou” |
| 54 | R3 | Both devices delete the same **note** offline | Both finish without a question and the **note** is gone |
| 55 | R3 | The phone deletes a **note** and the laptop **reviews** its **card**, before or after | Both finish without a question. The **note** is gone and the **review** stays in history |
| 56 | R3, R7 | The phone deletes a **note** and then its **deck**, and the laptop changes the **note** | Ask whether to keep the **note**. Keeping it brings back the **deck** on both devices. Leaving it deleted removes both |
| 57 | R2 | **Suspend** a **card**, **sync**, make it active and **sync** again | Both finish without a question. The **card** is active on both devices |
| 58 | R2 | The phone **suspends** a **card** and the laptop **buries** it, before or after | **Suspended** on both |
| 59 | R2 | Both devices have a **card** **suspended** independently. The laptop makes it active later | Active on both |
| 60 | R2 | The phone **buries** a **card** and the laptop makes it active later, or the other way round | The later change applies on both |
| 61 | R2 | A **card** was **suspended** before changes were recorded. The laptop then makes it active | It stays **suspended** until then. Active on both after **sync** |
| 62 | R3 | Two devices hold different contents for a word that has left the **lexicon**, at the same version | Both finish without a question and hold the same contents, including after later **lexicon** updates |
| 63 | R3 | The phone creates Travel for German → French. The laptop later creates Travel for Italian → English | Both finish without a question and have Travel and Travel 2, each with its own languages and **notes** |
| 64 | R3 | The phone deletes empty Travel and the laptop adds a **note** to it, before or after | Travel and its **note** are on both |
| 65 | R3 | The phone deletes empty Travel. The laptop deletes it too, or only renames it | Travel is deleted on both |
| 66 | R3 | Each device has a Default **deck** from an earlier version, the phone’s for German → French and the laptop’s later one for Italian → English | Both have Default and Italian, with the right **notes**, **cards** and **reviews** |
| 67 | R3 | The phone renames a **deck** and the laptop later changes its **card** types | Both changes apply on both devices |
