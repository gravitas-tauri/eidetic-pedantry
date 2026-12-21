---
id: BUG-04
title: Separate the links on the Purge local data confirmation screen
labels: bug
---

After a successful purge, the three links below “Local data removed from this device.” run together as “StudyImport notesRestore backup”. It is hard to tell where one link ends and the next begins.

This affects the confirmation screen from #93, described in [Purge local data, J1 step 5](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/purge-local-data/behaviour.md).

## Steps to reproduce

1. In a test profile with disposable data, open **Data** and select **Purge local data**.
2. Complete the purge and inspect the links below the confirmation message.

## Behaviour

Leave space between the confirmation message and the links. Give **Study**, **Import notes** and **Restore backup** enough space to read and select each one separately. Keep the links distinct when they wrap on narrow screens.

## Acceptance criteria

- [ ] On desktop and mobile, all three links are visually separate from each other and the confirmation message.
- [ ] At 320 CSS pixels wide, the links remain fully visible without overlap or horizontal scrolling.
- [ ] Focus moves to the confirmation message after the purge. Tab reaches each link in the order shown, with a visible focus indicator.
- [ ] Each link opens its existing destination by keyboard or touch.

## Out of scope

- Changes to what the purge removes, the steps to confirm it or the available destinations.
