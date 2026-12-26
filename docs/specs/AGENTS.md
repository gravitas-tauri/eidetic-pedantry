# Specs

A spec says how the app behaves. It always describes one state: the intended behaviour while work is planned or under way, the actual behaviour once merged. Read the repository [AGENTS.md](../../AGENTS.md) too.

## Keeping specs true

1. **Spec first.** A new story, a feature that extends another, or a bug whose fix changes behaviour starts by editing the spec. Then change the code. A story that extends a topic edits that topic's spec; a new folder is for a new topic only.
2. **Complete.** Reading the spec alone gives the whole behaviour. Edit in place: rewrite what no longer holds and delete what is obsolete. Never append.
3. **State, not change.** Write what the app does, not what changed. No "now", "no longer", "previously", "changed to", "added in", and no changelog or "Changes" section. Git and the issues hold history.
4. **Keep the reasoning that is still true.** Record decisions, trade-offs, justifications, compromises, deferred improvements and reasons for not doing something, where they apply: beside the rule or step, or under `Decisions`. When a change makes one stale, update or delete it. A reason for something that no longer holds is history.
5. **Status.** `planned` means the code may not match yet. `current` means it matches. The pull request that makes them match sets `current`.
6. **Bugs.** When the code differs from a clear `current` spec, fix the code within the requested scope. If the spec was wrong or silent, fix the spec first. A `planned` spec can differ from the code without indicating a bug. Flag conflicting requirements before choosing between them.

## Traceability

Keep issue numbers, work item IDs, PR references and links to individual tickets out of both spec files, including headers, examples and deferred work. Describe boundaries in plain language and link to related specs. Keep the reasons for decisions beside the rules they explain.

Use the [planning workflow](../development/README.md#planning-a-change) to establish the current need. Keep the original issue intact as design evolves. Record the connection in the [PR](../../.agents/skills/write-pr-message/SKILL.md). Link to the governing specs even when the code implements an existing rule exactly. Use file history to find the changes that introduced a rule.

Never edit a spec solely to add or remove a ticket reference. When a file needs a substantive edit, clean up its existing references in a separate pass. Leave other files, including the companion spec, until they need an edit of their own.

## Layout

Each topic has a folder, `docs/specs/<topic>/`, named for what the person does, such as `note-importing`. It holds:

| File | Answers | Contains |
| --- | --- | --- |
| `behaviour.md` | What can the person expect? | Journeys and exception paths or rules and outcomes, with decisions and acceptance examples |
| `implementation.md` | How is it built? | Layers, design, documents to update, verification |

Behaviour never goes in `implementation.md`, nor design in `behaviour.md`. Older specs use other layouts; convert them when you next change them.

## Choose a structure for `behaviour.md`

Start with the person's goal. Choose the structure that best explains what determines the result. Keep the two files and the same status, terminology and verification standards for both approaches.

| Approach | Use when | Organise around |
| --- | --- | --- |
| Journey-based | The order of actions, feedback or navigation matters, as in importing notes. | Where the person starts, what they do and see, where they end and what stays in their data. |
| Rule-based | The same inputs and conditions determine an outcome across tasks, as in [generating inflected forms](generating-inflected-forms/behaviour.md). | The relationship between the inputs, the rules that apply and the possible outcomes. |

When a journey uses a shared rule, link to the rule and describe how the person experiences its outcome. Keep the rule in one place. A rule-based spec needs no fictional interaction, numbered user steps or journey diagram.

Both structures start with a title, `Status:`, a link to the implementation, then **Purpose**. Explain who needs the behaviour, why, its scope and related tasks. Both end with **Decisions** (reasons and deferrals not already explained) and **Acceptance scenarios** or **Acceptance examples**.

While drafting, collect new terms and proposed definitions in **Glossary** after acceptance. Update the [shared glossary](../glossary.md) in the same pull request and remove those entries. Omit the empty section. Only a `planned` spec may end with **Open questions**, each with a proposed answer.

## Rule-based behaviour

Between purpose and decisions, use descriptive headings that fit the subject. Cover the following.

- **Inputs and relationships.** Start with a concrete example. Explain what is known, what is requested and what identifies each result. Use the shared vocabulary. A table, tree or worked calculation can show how values relate.
- **Rules.** Give each rule or closely related group a stable ID (`R1`, `R2`) and a descriptive heading. State the conditions and their consequences together. Show how rules combine and which takes precedence where conditions overlap. Use tables for repeated combinations.
- **Outcomes and limits.** Distinguish success, unsupported requests, missing or ambiguous inputs and partial results where applicable. Explain what is returned or stored and what remains unchanged. State invariants once.
- **Acceptance examples.** Link each example to rule IDs. Give concrete inputs and expected results, including boundaries, failure cases and important combinations. Cover every rule and distinct outcome. Include order, alternatives and side effects when they matter.

## Journey-based behaviour

Between purpose and decisions, include **Where it fits**, **Journeys**, **Exception paths** and **Reference**, in that order. Show how the person arrives and leaves, related journeys and one Mermaid flowchart of the journeys and their exception paths. Keep each journey to the happy path.

### Journeys

A journey is one goal told as a story with concrete values.

- ID (`J1`), a name for what the person achieves, **who and when** with real numbers ("128 notes, 1,284 events"), and the **start** in the app.
- Numbered steps, each opening with its actor, **Person** or **App**. Refer to a step as `J1.4`.
- Person steps say what they select, choose or enter. App steps quote the text shown that matters, and say what is read, written or handed over. Say what is stored or changed in the step where it happens.
- **End:** where the person is left, and what has changed.
- List the exception paths that leave it, and at which step.
- About a dozen steps at most; more means two journeys.

A step never contains "if", "unless", "otherwise" or "when it fails". A condition is a different path: write it as an exception path. A choice within the story, such as CSV or TSV, is a step; choices with different outcomes are different journeys.

### Exception paths

An exception path is anything but the happy path: an error, empty state, cancellation, conflict, refusal, limit, or the person leaving partway. Each has an ID (`E1`), a name, and:

- **Branches from:** the steps it leaves, such as `J1.4, J2.3`.
- **When:** the condition, in one sentence.
- **Path:** numbered steps, with actors, quoting the text shown.
- **Ends:** a named step to return to, or the end of the task. Say what was and was not stored.

A path that can occur at several steps is written once and lists them all. Check every step for: empty data, unreadable or invalid input, a failed read or write, another window or device changing the data, going offline, cancelling or leaving, and the same action twice. A path with no definite end is a missing path.

### Diagrams

Use `flowchart TD`, with node IDs that are step or path IDs without dots (`J1s3`, `E2`) and the real ID in the label. Journeys are the spine; exception paths branch off, labelled with the condition. Show where the person leaves the app. If diagram and text disagree, the text rules.

### Reference, decisions and scenarios

- **Reference:** one place per fact, linked from steps; use tables for repeated combinations.
- **Decisions:** the decision, why, and what was rejected or deferred and why. Only what is true now.
- **Scenarios:** one row for each journey, each exception path, and important combinations such as "J1 with E4". Specific enough to write a test, including what must not change.

## Style

- Plain, specific, short, present tense: "App shows…". Use numbers, names and exact text, not "some" or "appropriate".
- Make requirements easy to scan and edit: use a separate list item and Markdown source line for each distinct requirement, rather than a dense paragraph or table cell. Use indented sub-items only for details that clarify the parent requirement.
- Keep related conditions and outcomes together. Retain numbered journey and exception steps, examples, diagrams and tables where their structure makes relationships clearer.
- No module, function, file or library names in `behaviour.md`. Formats and fields the person sees are fine.
- Use relative links in the repository, and full `https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/...` URLs in text pasted into issues.

## Glossary conventions

In both `behaviour.md` and `implementation.md`, bold every use of a [glossary](../glossary.md) term in prose, lists and tables. Link the first use in **each file** directly to the term’s heading. For example, write `[**saved lexeme**](../../glossary.md#saved-lexeme)` first and `**saved lexemes**` later.

- Treat singular and plural as the same term. Mark the whole phrase for a compound term such as **saved lexeme**. A standalone **lexeme** has its own first use.
- Match the meaning. A German grammatical **case** uses the glossary sense. A test case does not.
- Leave headings, code and diagrams intact. Preserve existing links to other documents and bold the term within the link text. Use the first occurrence available for a glossary link.

Give each term a level-three Markdown heading in the shared glossary, such as `### Saved lexeme`. Alphabetise terms within each subject section. Use the heading as the link target and avoid HTML anchors. Explain the term in plain language with a concrete example. Where useful, show how related terms differ and how a value is represented in code.

## `implementation.md`

Start with the title, `Status:` and a link to the behaviour. Follow the [layer boundaries](../development/layer-boundaries.md). Include boundaries (what each layer gains and what does not change), design tied to journey and path IDs or rule IDs, cost and limits (see the [scheduling spec](scheduling/implementation.md)), the documents to update, and the tests that show each scenario or example holds. The same rules apply: current state, complete, no history.

## Before you finish

- Does the spec describe one state, with no history in it?
- Do spec and code agree, or is it marked `planned`?
- For journeys, does each condition branch from a named step to an exception path with a definite end? Does each scenario identify its path?
- For rules, can a reader predict the result from the stated inputs? Do acceptance examples cover each rule and outcome by ID?
- Do any diagrams agree with the text and do the implementation references resolve?
- Is each reason still true? Are new and revised terms defined only in the shared glossary before merge?
- Are glossary terms bold throughout both files, with the first use in each linked to the correct heading? Are entries alphabetical within each section?

## Rule-based template

```text
# <Topic>

Status: planned. [Implementation](implementation.md).

## Purpose

## <Inputs and relationships, with a worked example>

## R1 — <What determines the result>

## R2 — <How missing or conflicting inputs affect the result>

## Invariants

## Decisions

## Acceptance examples

| # | Rules | Given | Expected |
| --- | --- | --- | --- |
```

## Journey-based template

```text
# <Topic>: functional specification

Status: planned. [Implementation](implementation.md).

## Purpose

## Where it fits

## Journey J1: <what the person achieves>

**Who and when.**

**Start.**

1. **Person** …
2. **App** …

**End.**

**Paths that leave this journey:** E1 (step 2).

### Exception paths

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
