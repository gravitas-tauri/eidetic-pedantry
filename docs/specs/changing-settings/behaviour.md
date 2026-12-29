# Changing settings

Status: current. [Implementation](implementation.md).

## Purpose

A learner chooses session limits and how the app looks on this device. Settings and Study share session defaults.

## Set my preferences

- I open Settings and see my saved Theme and Session defaults, or their defaults on first use.
- I choose **Theme** and preview Light or Dark immediately.
- In **Session defaults** I edit Session size and Minimum new together, for example 12 and 2.
- I can work in only one dialog at a time. I finish or cancel before using another preference or data tool.
- **Save** is unavailable until I change a value or need to replace an invalid stored choice.
- Save writes only the open dialog’s settings, closes it, refreshes both rows and announces “Settings saved.”
- If the refresh fails, I still see that the save succeeded. **Try again** reloads the settings without repeating the write.
- Cancel, Escape, tapping outside or leaving without saving discards the draft and restores my saved theme.
- If settings cannot load I can retry. Data tools remain available. Invalid choices show defaults with a warning before replacement.
- Invalid input focuses the first error and explains the range. A failed save keeps the dialog, draft and preview open for retry.
- If another window changes the same setting, I can discard my draft with **Reload settings**. Changes to the other preference do not block saving.
- A successful restore applies the restored theme and session defaults. A failed purge reloads saved settings when storage reopens.

<a id="e8-leave-during-a-save"></a>

- While saving, repeated submissions and navigation are blocked. Closing or reloading requests a browser warning, which browsers may suppress.

[Settings](../app-navigation/behaviour.md#settings) also contains data tools, dictionaries and app information.

## Reference

| Choice | Values and defaults |
| --- | --- |
| Session size | Positive whole number, initially 10. |
| Minimum new | Whole number from zero to Session size, initially 5. |
| Theme | Light (default) or Dark, previewed immediately and persisted on Save. Other windows pick up changes on reload. A restored theme applies immediately here. |

Backups store session defaults separately from theme. Settings preserves older filter and strictness values for backup compatibility. They have no effect on Study, Stats or self-grading. [Restore](../restore-backup/behaviour.md) resolves conflicting settings. Purge clears them.

## Decisions

Separate dialogs keep a preview or incomplete pair of limits out of backup, restore and purge.

Learning objectives narrow languages and card types for a session. Global and per-deck settings do not restrict selection.

## Acceptance examples

- Preview Dark, cancel, then open a data tool. Light remains active and nothing was written.
- Save Dark and limits 12 and 2. If purge fails and storage reopens, both rows still show those values.
- Change the limits in Study while editing Theme. Saving Dark preserves the limits from Study. The row and the next Session defaults dialog both show the new limits.
- Reopen offline with Dark and limits 12 and 2 retained. All four cards qualify despite saved filters.
- After saving Dark, selecting Light once previews Light and one save persists it.
- Failed read offers retry without an editable blank form.
- Invalid choices survive opening and leaving.
- Leaving before Save preserves Light.
- Entering 13 minimum new for size 12 blocks save and restores focus.
- Failed save keeps the Dark preview. Leaving restores Light.
- A second window cannot silently replace a saved edit.
- Only a pending save blocks navigation and requests a browser warning. An unsaved draft, success, failure and conflict allow leaving.
