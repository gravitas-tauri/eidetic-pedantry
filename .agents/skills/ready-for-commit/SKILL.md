---
name: ready-for-commit
description: Run the quick automated checks on one proposed commit in this repository, including IDE inspections. No review or checklist, and no commit message. For the full check before pushing use ready-for-push.
---

# Check one proposed commit

Automated checks only. Do not review the design, apply the change checklist or read specs. That happens once, before pushing. Change nothing. To check several commits in one session, repeat these steps without reloading this skill.

1. Run `node scripts/dev-cycle-check.mjs commit`. It runs the related tests, lint, types and whitespace checks on all pending changes. Add test paths only if the related tests would miss the change.
2. Inspect every file it lists under `inspect` with the [IDE tool](../../../docs/development/testing.md#ide-inspections), all in one turn.
3. Glance at the file list for anything that does not belong in the commit.

Return **ready**, or **blocked** with the failures. Block on a failed check, an IDE error, an IDE warning that shows a real fault, or a file that does not belong. Ignore weak warnings and style suggestions. If the IDE is unavailable, say so and carry on.
