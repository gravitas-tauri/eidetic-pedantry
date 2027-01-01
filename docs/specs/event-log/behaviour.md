# Event log

Status: current. [Implementation](implementation.md).

## Purpose

The [**event log**](../../glossary.md#event-log) lets a learner reopen the app offline or [**restore**](../../glossary.md#restore) a [**backup**](../../glossary.md#backup) and recover their content and study progress. The [**event** catalogue](implementation.md#event-catalogue) lists what each action saves.

[**Saved filters**](../../glossary.md#saved-filter) survive offline reopening and a **backup** round trip. Replaying their edits and deletions leaves [**cards**](../../glossary.md#card) and [**reviews**](../../glossary.md#review) untouched. A **backup** without filters remains usable.

## A correction after study

A learner saves *la casa* with the meaning “house” and creates two [**cards**](../../glossary.md#card). They [**review**](../../glossary.md#review) recognition, correct the meaning to “house, home” and undo the **review**.

Both **cards** show the corrected meaning. Recognition returns to its initial schedule. Production keeps its own schedule. The history still contains the original meaning, the correction, the **review** and the undo.

## R1 — Keep earlier actions

Each saved change appends an [**event**](../../glossary.md#event). Creating or editing a [**deck**](../../glossary.md#deck) or [**note**](../../glossary.md#note) records its complete contents at that point. Linking a **note** to a [**lexeme**](../../glossary.md#lexeme), removing the link and declining a suggestion are separate decisions.

Deleting a **note** removes it, its link and its **cards** from current use. Earlier content and **reviews** remain in the history and in subsequent [**backups**](../backup-data/behaviour.md). Ordinary deletion therefore offers no guarantee of erasure.

One device can delete a **note** while another still uses it. When their histories combine:

- Two deletions agree, and the **note** stays deleted.
- The **note** also stays deleted if the other device only **reviewed** it, added **cards** to it or changed its link. Those actions stay in the history.
- A deletion and an edit compete until a later decision follows both of them.
  - Keeping the edited **note** brings back its link, **cards**, schedules and **reviews**, as if it had never been deleted.
  - Keeping the deletion leaves the edit in the history.

Devices can also change a **deck** without knowing of each other’s changes. Their histories combine under the [rules for decks](../managing-decks/behaviour.md#changes-from-another-device), which keep every **note**.

## R2 — Keep progress with the card

Editing a **note** preserves each **card**’s identity, even when the learner replaces the target text or meaning. For an unrelated word, create a new **note** to start fresh.

Using a [grammar card](../study-session/behaviour.md#grammar-practice) in different sessions preserves its schedule. Undo excludes only the selected **review** when the app [rebuilds schedules](../scheduling/behaviour.md). Later **reviews** still count.

## R3 — Combine histories safely

During [**restore**](../restore-backup/behaviour.md), the same **event** counts once, even across repeated imports. Two separate **reviews** with identical [**grades**](../../glossary.md#grade) and times still count separately.

If the same **event** ID describes different actions or a required **card** is missing, the app cannot safely rebuild the history. It leaves local data unchanged.

## Decisions

Keeping earlier actions makes undo and repeated **restore** possible. It also means a **backup** can include sensitive text that the learner has since edited out. Settings and [**saved lexemes**](../../glossary.md#saved-lexeme) travel separately in the [**backup** format](../../file-formats.md#json-backup).

## Acceptance examples

| Rules | Given | Expected result |
| --- | --- | --- |
| R1, R2 | Correct “house” and undo the only recognition **review**. | Both **cards** show the correction. Only recognition loses a **review**. |
| R1 | Decline a link, later accept it, then delete the **note**. | Both decisions remain in history. No active link or **card** remains. |
| R2 | Study a plural through two different filters. | The same **card** resumes its schedule. |
| R2 | Undo the first of two **reviews** in the history. | Scheduling uses only the second **grade** from the initial state. |
| R1, R3 | Combine a deletion with a **review** made elsewhere, in either order. | The **note** stays deleted. The **review** remains in history. |
| R1, R2, R3 | Combine a deletion with an edit and a **review** made elsewhere, then keep the edit. | The edited **note** returns with its **cards**, and the **review** counts. |
| R1, R3 | Save two filters, delete one and **restore** twice. | Only the surviving **saved filter** appears, once. |
| R3 | **Restore** the same two distinct **reviews** twice. | Both count exactly once. |
| R3 | **Restore** conflicting copies of one **event** or a **review** with no **card**. | Neither case writes any changes. |
