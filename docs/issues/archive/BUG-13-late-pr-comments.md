---
id: BUG-13
title: Report general PR comments posted after the first development cycle wait
labels: bug
---

In the optional development cycle, a general comment such as "hold this", posted on a PR after the first wait, is never reported. The cycle can then merge over it.

`dev-cycle-pr-wait` reports general comments only on the first wait. Later waits use `--ci-only`, which leaves them out because they cannot be resolved and handled ones would be reported again. GitHub does not block a merge on general comments, and `dev-cycle-finish` does not read them. Comments on specific lines are unaffected.

## Behaviour (optional)

- A later wait reports a general comment that has not been handled.
- A comment already handled does not stop the cycle again.

One option is to treat a comment as handled once its link is in the review log.

## Examples (optional)

- [ ] Someone comments "hold this" while CI reruns. The next wait reports it.
- [ ] A comment already logged is not reported by the next wait.

## Out of scope

- Comments posted after the final wait.
