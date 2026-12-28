# Specs

A spec says how the app behaves. It always describes one state: the intended behaviour while work is planned or under way, the actual behaviour once merged. Read the repository [AGENTS.md](../../AGENTS.md) too.

## Keeping specs true

1. **Spec first.** A new story, a feature that extends another, or a bug whose fix changes behaviour starts by editing the spec. Then change the code. A story that extends a topic edits that topic's spec; a new folder is for a new topic only.
2. **Complete.** Describe the whole task and link to shared rules where they apply. Edit in place: rewrite what no longer holds and delete what is obsolete. Never append.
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
| `behaviour.md` | What can the person expect? | Journeys and their outcomes or rules and outcomes, with decisions and acceptance examples |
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

Write in the first person as someone trying to achieve a goal. Use short headings for pages or tasks, such as **Library** or **Correct a note**. See [Getting around the app](app-navigation/behaviour.md) and [Import notes](note-importing/behaviour.md).

- For a page, start with “On the Library page I can” and list the available actions and destinations.
- For a task, use bullets in the order I encounter things. Say where I start, what I choose, what I see and where I end up. Mention what gets saved, discarded or left unchanged when it matters.
- Put a condition and its outcome together. For example, “If saving fails, I keep my draft and can try again.” Group several related problems under a short heading when that makes them easier to find.
- Cover relevant empty states, invalid input, failures, concurrent changes, offline use, repeated actions and leaving partway. Explain how I can recover or leave safely.
- Link to the [IDLE guidelines](../idle-design-musings.md) for shared controls, layout and feedback. Check navigation against the [prototype](../design/idle/README.md). Keep task-specific behaviour and safeguards explicit, including those the prototype skips.
- Use a reference section or table for detailed rules shared across several actions. Keep the reason for a decision beside it or under **Decisions**.
- Finish with concrete **Acceptance examples** covering success, important alternatives and failures. Give enough detail to test the outcome and what must remain unchanged.

Journey IDs, actor labels, numbered steps, separate exception paths and flowcharts are optional. Use a diagram only when it clarifies a complicated choice or return route.

## Style

- Write short, specific sentences in the present tense. Use concrete values and quote exact wording when it affects a decision.
- Make requirements easy to scan and edit: use a separate list item and Markdown source line for each distinct requirement, rather than a dense paragraph or table cell. Use indented sub-items only for details that clarify the parent requirement.
- No module, function, file or library names in `behaviour.md`. Formats and fields the person sees are fine.
- Use relative links in the repository, and full `https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/...` URLs in text pasted into issues.

## Glossary conventions

In both `behaviour.md` and `implementation.md`, bold every use of a [glossary](../glossary.md) term in prose, lists and tables. Link the first use in **each file** directly to the term’s heading. For example, write `[**saved lexeme**](../../glossary.md#saved-lexeme)` first and `**saved lexemes**` later.

- Treat singular and plural as the same term. Mark the whole phrase for a compound term such as **saved lexeme**. A standalone **lexeme** has its own first use.
- Match the meaning. A German grammatical **case** uses the glossary sense. A test case does not.
- Leave headings, code and diagrams intact. Preserve existing links to other documents and bold the term within the link text. Use the first occurrence available for a glossary link.

Give each term a level-three Markdown heading in the shared glossary, such as `### Saved lexeme`. Alphabetise terms within each subject section. Use the heading as the link target and avoid HTML anchors. Explain the term in plain language with a concrete example. Where useful, show how related terms differ and how a value is represented in code.

## `implementation.md`

Start with the title, `Status:` and a link to the behaviour. Follow the [layer boundaries](../development/layer-boundaries.md). Include boundaries (what each layer gains and what does not change), design linked to relevant journey headings or rule IDs, cost and limits (see the [scheduling spec](scheduling/implementation.md)), the documents to update, and the tests that show each scenario or example holds. The same rules apply: current state, complete, no history.

## Before you finish

- Does the spec describe one state, with no history in it?
- Do spec and code agree, or is it marked `planned`?
- For journeys, can I follow the task from start to finish, see what changes and recover if something goes wrong? Do the examples cover the important outcomes?
- Does navigation agree with the guidelines and prototype? Are shared conventions linked where needed?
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

Use the page overview, the task bullets or both. Repeat headings only where they help the reader.

```text
# <Topic>

Status: planned. [Implementation](implementation.md).

## Purpose

I want to <goal> so I can <benefit>.

## <Page or task>

On <page> I can

- <action and destination>
- <another action and what I see>.

## <What I want to do>

- I choose <action> and see <result>.
- If <problem>, I can <recovery action>. <What happens to my work>.
- When I <finish or cancel>, I return to <place>. <What changed or stayed the same>.

## Decisions

- <Choice and reason, if not already explained>.

## Acceptance examples

- <Starting situation and action>. <Expected result>.
- <Failure or cancellation>. <Recovery and what stays unchanged>.
```
