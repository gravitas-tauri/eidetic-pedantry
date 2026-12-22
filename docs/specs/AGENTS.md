# Specs

A spec says how the app behaves. It always describes one state: the intended behaviour while work is planned or under way, the actual behaviour once merged. Read the repository [AGENTS.md](../../AGENTS.md) too.

## Keeping specs true

1. **Spec first.** A new story, a feature that extends another, or a bug whose fix changes behaviour starts by editing the spec. Then change the code. A story that extends a topic edits that topic's spec; a new folder is for a new topic only.
2. **Complete.** Reading the spec alone gives the whole behaviour. Edit in place: rewrite what no longer holds and delete what is obsolete. Never append.
3. **State, not change.** Write what the app does, not what changed. No "now", "no longer", "previously", "changed to", "added in", and no changelog or "Changes" section. Git and the issues hold history.
4. **Keep the reasoning that is still true.** Record decisions, trade-offs, justifications, compromises, deferred improvements and reasons for not doing something, where they apply: beside the rule or step, or under `Decisions`. When a change makes one stale, update or delete it. A reason for something that no longer holds is history.
5. **Status.** `planned` means the code may not match yet. `current` means it matches. The pull request that makes them match sets `current`.
6. **Bugs.** When the code differs from a clear `current` spec, fix the code within the requested scope. If the spec was wrong or silent, fix the spec first. A `planned` spec can differ from the code without indicating a bug. Flag conflicting requirements before choosing between them.

## Layout

Each topic has a folder, `docs/specs/<topic>/`, named for what the person does, such as `note-importing`. It holds:

| File | Answers | Contains |
| --- | --- | --- |
| `behaviour.md` | What does the person do, and what does the app do back? | Journeys, exception paths, reference, decisions, acceptance scenarios |
| `implementation.md` | How is it built? | Layers, design, documents to update, verification |

Behaviour never goes in `implementation.md`, nor design in `behaviour.md`. Older specs use other layouts; convert them when you next change them.

## Start with the person

Describe the app as a person moves through it, not as a list of pages or features. A journey shows how the app holds together: where the person starts, what they do and see, where they end, and what stays in their data.

## `behaviour.md`

Sections, in order:

1. **Header.** Title, `Status:` and links to the issues it serves.
2. **Purpose.** Who wants this and why, what is out of scope, what it relates to.
3. **Where it fits.** How the person arrives and leaves, which journeys it connects to, and one Mermaid flowchart of the journeys and the exception paths leaving them.
4. **Journeys.** The happy path only.
5. **Exception paths.** Everything else, one entry each.
6. **Reference.** Facts that are not steps: formats, data rules, limits, things always true.
7. **Decisions.** Reasoning and deferrals not already beside a rule.
8. **Acceptance scenarios.** One table row per path.
9. **Glossary.** While drafting, list new terms and proposed changes to existing definitions here. Update the [shared glossary](../glossary.md) in the same pull request, then remove those entries from the spec. Omit this section when empty.
10. **Open questions.** Only while `planned`, each with a proposed answer. Remove once settled.

## Journeys

A journey is one goal told as a story with concrete values.

- ID (`J1`), a name for what the person achieves, **who and when** with real numbers ("128 notes, 1,284 events"), and the **start** in the app.
- Numbered steps, each opening with its actor, **Person** or **App**. Refer to a step as `J1.4`.
- Person steps say what they select, choose or enter. App steps quote the text shown that matters, and say what is read, written or handed over. Say what is stored or changed in the step where it happens.
- **End:** where the person is left, and what has changed.
- List the exception paths that leave it, and at which step.
- About a dozen steps at most; more means two journeys.

A step never contains "if", "unless", "otherwise" or "when it fails". A condition is a different path: write it as an exception path. A choice within the story, such as CSV or TSV, is a step; choices with different outcomes are different journeys.

## Exception paths

An exception path is anything but the happy path: an error, empty state, cancellation, conflict, refusal, limit, or the person leaving partway. Each has an ID (`E1`), a name, and:

- **Branches from:** the steps it leaves, such as `J1.4, J2.3`.
- **When:** the condition, in one sentence.
- **Path:** numbered steps, with actors, quoting the text shown.
- **Ends:** a named step to return to, or the end of the task. Say what was and was not stored.

A path that can occur at several steps is written once and lists them all. Check every step for: empty data, unreadable or invalid input, a failed read or write, another window or device changing the data, going offline, cancelling or leaving, and the same action twice. A path with no definite end is a missing path.

## Diagrams

Use `flowchart TD`, with node IDs that are step or path IDs without dots (`J1s3`, `E2`) and the real ID in the label. Journeys are the spine; exception paths branch off, labelled with the condition. Show where the person leaves the app. If diagram and text disagree, the text rules.

## Reference, decisions and scenarios

- **Reference:** one place per fact, linked from steps; prefer tables.
- **Decisions:** the decision, why, and what was rejected or deferred and why. Only what is true now.
- **Scenarios:** one row for each journey, each exception path, and important combinations such as "J1 with E4". Specific enough to write a test, including what must not change.

## Style

- Plain, specific, short, present tense: "App shows…". Use numbers, names and exact text, not "some" or "appropriate".
- No module, function, file or library names in `behaviour.md`. Formats and fields the person sees are fine.
- Use relative links in the repository, and full `https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/...` URLs in text pasted into issues.

## `implementation.md`

Follow the [layer boundaries](../development/layer-boundaries.md). Include boundaries (what each layer gains and what does not change), design tied to journey and path IDs, cost and limits (see the [scheduling spec](scheduling/implementation.md)), the documents to update, and the tests that show each scenario holds. The same rules apply: current state, complete, no history.

## Before you finish

- Does the spec describe one state, with no history in it?
- Do spec and code agree, or is it marked `planned`?
- Is every condition in an exception path, and none in a journey?
- Does every path start from a named step and end somewhere definite?
- Does every scenario point to a path, and the diagram match the text?
- Is each reason still true? Are new and revised terms defined only in the shared glossary before merge?

## Template

```text
# <Topic>: functional specification

Status: planned. Issues: [#N](https://github.com/gravitas-tauri/eidetic-pedantry/issues/N). Design: [implementation](implementation.md).

## Purpose

## Where it fits

## Journey J1: <what the person achieves>

**Who and when.**

**Start.**

1. **Person** …
2. **App** …

**End.**

**Paths that leave this journey:** E1 (step 2).

## Exception paths

### E1: <name>

- **Branches from:** J1 step 2. **When:** …
- **Path:**
  1. **App** …
- **Ends:** …

## Reference

## Decisions

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |

## Glossary

## Open questions
```
