# Changing settings

Status: current. [Implementation](implementation.md).

## Purpose

A learner chooses session limits and how the app looks on this device. Settings and Study share session defaults.

## Where it fits

From Data, open Settings and return with Back or use another tab. Everything works offline.

```mermaid
flowchart TD
 J1s1["J1.1 Data → Settings"] --> J1s2["J1.2 Read choices"]
 J1s2 -->|Read fails| E1["E1 Retry"]
 E1 --> J1s2
 J1s2 -->|Invalid data| E2["E2 Defaults"]
 E2 --> J1s3
 J1s2 --> J1s3["J1.3 Edit"]
 J1s3 -->|Leave| E3["E3 Discard and exit"]
 J1s3 --> J1s4["J1.4 Save"]
 J1s4 -->|Invalid input| E4["E4 Correct selection"]
 E4 --> J1s3
 J1s4 -->|Write fails| E5["E5 Retry save"]
 E5 --> J1s4
 J1s4 -->|Stale| E6["E6 Reload choices"]
 E6 --> J1s2
 J1s4 -->|Leave during save| E8["E8 Protect pending save"]
 E8 -->|Stay| J1s5
 E8 -->|Leave browser page| Exit["Exit with result unknown"]
 J1s4 --> J1s5["J1.5 Saved"]
 J1s5 --> J1s6["J1.6 Study"]
```

## Journey J1: Set session defaults

**Who and when.** A learner has 2 French and 2 German cards, one of each type per language, all new.

**Start.** Data.

1. **Person** opens “Settings”.
2. **App** reads local choices and shows the [defaults](#reference) on first use. Theme, Session size and Minimum new are the only controls.
3. **Person** sets Session size to 12 and Minimum new to 2, and chooses Dark. The app previews Dark on the first selection.
4. **Person** selects “Save settings”.
5. **App** saves the choices together, keeps Dark and announces “Settings saved.” Repeated submissions during a save have no effect.
6. **Person** opens Study and starts a session.
7. **App** counts four new cards and offers all four.

**End.** The learner is in Study. All four cards remain stored.

**Paths that leave this journey:** E1 and E2 at J1.2, E3 at J1.3, E4–E6 and E8 at J1.4.

## Exception paths

### E1: Read failure
- **Branches from:** J1.2. **When:** Storage cannot be read.
- **Path:**
  1. **App** shows “Could not load settings.”
  2. **Person** selects “Try again”.
- **Ends:** J1.2 without writing.

### E2: Invalid choices
- **Branches from:** J1.2. **When:** Stored choices are malformed or unsupported.
- **Path:**
  1. **App** uses defaults and shows “Stored settings are invalid. Saving will replace them.”
- **Ends:** J1.3 with the original retained until explicit save.

### E3: Leave
- **Branches from:** J1.3. **When:** The learner leaves before saving.
- **Path:**
  1. **App** discards the draft and restores the saved theme.
- **Ends:** At the destination with saved choices intact.

### E4: Invalid input
- **Branches from:** J1.4. **When:** A session limit is invalid.
- **Path:**
  1. **App** focuses the first invalid session field and explains the allowed range.
- **Ends:** J1.3 without writing.

### E5: Write failure
- **Branches from:** J1.4. **When:** Storage rejects the write.
- **Path:**
  1. **App** says “Could not save settings. Try again.” and keeps the draft.
- **Ends:** J1.4 with saved choices intact.

### E6: Concurrent edit
- **Branches from:** J1.4. **When:** Stored preferences or edited session defaults differ from those opened.
- **Path:**
  1. **App** says “Settings changed in another window.”
  2. **Person** selects “Reload settings” to discard the draft.
- **Ends:** J1.2 without overwriting the other edit.

### E8: Leave during a save
- **Branches from:** J1.4. **When:** The learner tries to leave while the save is pending.
- **Path:**
  1. **App** blocks in-app navigation and requests a browser warning on reload or tab close. Browsers may suppress the warning.
  2. **Person** stays to await the result or leaves through the browser.
- **Ends:** Staying lets the save finish at J1.5, E5 or E6. Leaving ends the task without confirmation of what was stored.

## Reference

| Choice | Values and defaults |
| --- | --- |
| Session size | Positive whole number, initially 10. |
| Minimum new | Whole number from zero to Session size, initially 5. |
| Theme | Light (default) or Dark, previewed immediately and persisted on Save settings. Other windows and restored themes take effect on reload. |

Backups store session defaults separately from theme. Settings preserves older filter and strictness values for backup compatibility. They have no effect on Study, Stats or self-grading. Restore keeps existing choices. Purge clears them.

## Decisions

Learning objectives narrow languages and card types for a session. Global and per-deck settings do not restrict selection.

## Acceptance scenarios

| Path | Expected |
| --- | --- |
| J1 | Reopen offline with Dark and limits 12 and 2 retained. All four cards qualify despite saved filters. |
| J1 repeated | After saving Dark, selecting Light once previews Light and one save persists it. |
| E1 | Failed read offers retry without an editable blank form. |
| E2 | Invalid choices survive opening and leaving. |
| E3 | Leaving before Save preserves Light. |
| E4 | Entering 13 minimum new for size 12 blocks save and restores focus. |
| E5 | Failed save keeps the Dark preview. Leaving restores Light. |
| E6 | A second window cannot silently replace a saved edit. |
| E8 | Only a pending save blocks navigation and requests a browser warning. An unsaved draft, success, failure and conflict allow leaving. |
