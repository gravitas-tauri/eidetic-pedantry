# Triage

Use this to decide what to do with a finding from a check, a review, CI or a PR comment. The aim is to fix what is likely to cause a problem in use, and leave the rest alone.

## Rate the finding

Every finding needs a realistic trigger: what someone does, and what goes wrong. Without one, rate it contrived. Judge the evidence for yourself. A reviewer's severity label is only a claim.

| Axis | Ratings |
| --- | --- |
| **Likelihood** | **Likely** in normal use. **Plausible** in a realistic but uncommon situation. **Contrived** if it needs an improbable combination of events. |
| **Consequence** | **Serious**: lost or corrupted data, exposed private data, a core journey broken or unusable by keyboard, the requested behaviour missing, or a required check failing. **Moderate**: a wrong result someone can recover from, or instructions that contradict each other or mislead. **Minor**: appearance, wording or style. |
| **Effort** | **Small**: contained within the area being changed and quick to verify. **Large**: anything else. |

Rate a missing test by the fault it would let through. Rate documentation by what a reader would do wrong.

A correct finding is not always worth fixing. Missing glossary links, cosmetic formatting, emphasis and clearer wording are **minor**, even when a repository guide asks for them. If one would mislead someone, or make something hard to read or use, such as poor text contrast, rate it at least **moderate**.

## Choose the outcome

| Consequence | Likely | Plausible | Contrived |
| --- | --- | --- | --- |
| **Serious** | Fix | Fix | Fix if small, otherwise prepare an issue |
| **Moderate** | Fix if small, otherwise prepare an issue | Fix if it takes less work than writing the issue, otherwise prepare an issue | Ignore |
| **Minor** | Ignore | Ignore | Ignore |

- **Fix** blocks the push until corrected.
- **Prepare an issue** means writing a draft under the [issue guide](../issues/AGENTS.md). It does not block.
- **Ignore** means listing the finding in one line, with its ratings. It does not block.

## Exceptions

- **Existing faults.** If the change neither caused nor worsened the fault, prepare an issue at most. Fix it only if the change is unsafe to ship without the fix.
- **Product decisions.** Never choose how the app should work in order to close a finding. If the specs do not settle it, mark the finding **needs decision**. It blocks the push only if the change cannot ship without an answer. Otherwise prepare an issue that asks the question.
- **Large serious fixes.** If the fix needs a redesign or goes well beyond the requested scope, mark it **needs decision**.
- **Standing decisions.** An existing decision about how to handle a type of finding takes precedence, such as the one for [browser navigation](README.md#browser-navigation).
