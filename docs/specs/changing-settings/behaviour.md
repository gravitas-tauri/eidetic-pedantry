# Changing settings

Status: current. [Implementation](implementation.md).

## Purpose

A learner chooses session limits and how the app looks on this device. Settings and Study share session defaults.

## Set my preferences

- I open the Settings tab and see my saved theme and study limits, or their defaults on first use.
- I choose Dark and see it immediately. I set Session size to 12 and Minimum new to 2.
- Save settings is unavailable until I change a value or need to replace invalid stored choices.
- Closing a data dialog without making changes keeps my draft. A successful restore replaces the draft with the resulting saved settings.
- **Save settings** saves all three together and announces “Settings saved.” On Study I can start with all four available new cards if nothing else is due.
- Leaving before saving restores my saved theme and discards the draft.
- If settings cannot load I can retry. Invalid stored choices show defaults with a warning that saving will replace them.
- Invalid input focuses the first error and explains the range. A failed save keeps my draft and theme preview.
- If another window saves first, I can discard my draft with **Reload settings**.

<a id="e8-leave-during-a-save"></a>

- While saving, repeated submissions and navigation are blocked. Closing or reloading requests a browser warning, which browsers may suppress.

[Settings](../app-navigation/behaviour.md#settings) also contains data tools, dictionaries and app information.

## Reference

| Choice | Values and defaults |
| --- | --- |
| Session size | Positive whole number, initially 10. |
| Minimum new | Whole number from zero to Session size, initially 5. |
| Theme | Light (default) or Dark, previewed immediately and persisted on Save settings. Other windows pick up changes on reload. A restored theme applies immediately here. |

Backups store session defaults separately from theme. Settings preserves older filter and strictness values for backup compatibility. They have no effect on Study, Stats or self-grading. [Restore](../restore-backup/behaviour.md) resolves conflicting settings. Purge clears them.

## Decisions

Learning objectives narrow languages and card types for a session. Global and per-deck settings do not restrict selection.

## Acceptance examples

- Reopen offline with Dark and limits 12 and 2 retained. All four cards qualify despite saved filters.
- After saving Dark, selecting Light once previews Light and one save persists it.
- Failed read offers retry without an editable blank form.
- Invalid choices survive opening and leaving.
- Leaving before Save preserves Light.
- Entering 13 minimum new for size 12 blocks save and restores focus.
- Failed save keeps the Dark preview. Leaving restores Light.
- A second window cannot silently replace a saved edit.
- Only a pending save blocks navigation and requests a browser warning. An unsaved draft, success, failure and conflict allow leaving.
