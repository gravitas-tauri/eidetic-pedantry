# Writing issue specs

Each `.md` file directly in this folder, other than `AGENTS.md` and `README.md`, is one **issue spec**: the source of one GitHub issue. `import_issues.sh` creates the issues. Subfolders are ignored.

## Who runs the script

Only a human maintainer runs `import_issues.sh`. This applies to every command below, including `--pull` and `--dry-run`. Agents check the live issues, prepare Markdown and leave validation and upload to the maintainer. For an update, edit the maintainer's pulled file. If it is unavailable, provide proposed changes for the maintainer to apply after pulling. Never fabricate the `base` or `update` fields.

## Capture the need

An issue is a placeholder. Briefly explain the problem, who encounters it and why it matters. Examples and assumptions are provisional. Design happens [when work starts](../development/README.md#planning-a-change). The [specs](../specs/README.md) govern implementation and verification. Only prepare an issue update when explicitly requested.

An issue spec is used once. After upload the script moves it to `archive/`. Never edit an archived file, and never treat it as current: read the issue on GitHub.

## Link to the governing specs

When preparing a new issue or updating an open one, check the [spec index](../specs/README.md). Link directly to each existing behaviour or implementation spec that governs the work, including rules the change must preserve. Name the relevant journey, rule or section where useful. Keep the scope and acceptance criteria readable on their own.

Use full GitHub URLs on `main`. If no relevant spec exists yet, omit the section and describe the intended behaviour in the issue. The PR links to any new specs. Leave historical issues and archived files alone.

## When a change affects existing issues

Only when preparing issue Markdown, check which existing issues its behaviour touches, and whether each is open or closed on GitHub.

| Affected issue | What to do |
| --- | --- |
| Closed (completed) | Never change it. Include the change in the issue spec you are writing, or write a new one (`BUG-` if the behaviour is wrong). Name the old issue in the body, e.g. "Changes behaviour from #46". |
| Open, not started | Have the maintainer pull the issue before editing the update file. |
| Open, in progress | Ask before updating it. |

### Updating an open issue (maintainer commands)

```sh
./docs/issues/import_issues.sh --pull UC-28   # or an issue number
# edit the update-*.md file it writes
./docs/issues/import_issues.sh --dry-run
./docs/issues/import_issues.sh
```

The pulled file holds the live title, body, labels, phase and dependencies. Each value replaces the one on GitHub, so removing a label or dependency removes it there. Leave `update` and `base` alone. The script refuses the upload if the issue has closed or changed since the pull.

The repository [AGENTS.md](../../AGENTS.md) still applies. Use [glossary](../glossary.md) terms: one word per concept, one concept per word. List any new or changed term in the issue spec.

## Format

File name: the ID and a short slug, such as `UC-36-end-session.md`.

```markdown
---
id: UC-36
title: Choose a session size
labels: usecase, study
phase: 1
depends-on: UC-24, FD-13, #12
---
 
One or two sentences on what the person can do, and why.

## Relevant specs

- [Study session](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/study-session/behaviour.md)
 
## Behaviour (optional)
 
- What happens, including empty and failure states.
 
## Examples (optional)
 
- [ ] A result someone can check.
 
## Out of scope
 
- What this issue does not cover.
```

The example ID, title and dependencies are illustrative.

| Key | Required | Rules |
| --- | --- | --- |
| `id` | For a new issue | A prefix from the table below, a hyphen, a number. Never reuse or renumber. |
| `title` | Yes | A short phrase, without the ID. No quotes needed. |
| `labels` | No | Comma-separated. Each must already exist on GitHub. |
| `phase` | No | A number from the Phases table in `bootstrap/use-cases.md`. Adds the `phase-N` label and the milestone. |
| `depends-on` | No | Comma-separated IDs or `#numbers` of the issues that block this one. |

Write each value on one line. The only other keys are `update` and `base`, written by `--pull`.

## Choosing a prefix

| Prefix | For | Label | Branch prefix |
| --- | --- | --- | --- |
| `UC-` | Something a person can do with the app | `usecase` | `feature/` |
| `FD-` | New technical groundwork that use cases depend on | `foundation` | `feature/` |
| `BUG-` | Behaviour that is wrong | `bug` | `bugfix/` |
| `CHORE-` | Upkeep with no change in behaviour: refactoring, dependency updates, CI | `chore` | `chore/` |
| `DOC-` | Documentation only | `documentation` | `doc/` |

Include the matching label in `labels`. The script does not add it from the prefix. The `chore` label must be created on GitHub before first use.

Branch names follow the [branching guide](../development/branching.md).

## Choosing an ID

Use a number not found in `bootstrap/issue-map.json`, `issue-map.json` here, any issue spec here, or an issue title on GitHub.

The `bootstrap/` folder holds the original use cases, their issue map and `import_issues.py`. Do not add new items to `bootstrap/use-cases.md`: `import_issues.py` would create a second issue for each.

## Choosing Labels

Choose as many from the following list of labels as appropriate.  

| Name          | Description                                                  |  
| ---           | ------------------------------------------------------------ |
| bug           | Something isn't working                                      |
| documentation | Improvements or additions to documentation                   |
| enhancement   | New feature or request                                       |
| capture       | Use-case area: capture                                       |
| chore         | Maintenance task, upkeep, refactoring, dependency updates, IC, etc |
| data          | Use-case area: progress and data                             |
| expand        | Use-case area: expand a note                                 |
| foundation    | Technical work the use cases depend on                       |
| organize      | Use-case area: organize                                      |
| phase-0       | Phase 0: MVP                                                 |
| phase-1       | Phase 1: Usable daily driver                                 |
| phase-2       | Phase 2: Grammar layer                                       |
| phase-3       | Phase 3: Sync and a few users                                |
| phase-4       | Phase 4: Nice-to-haves                                       |
| study         | Use-case area: study                                         |
| usecase       | Something a person does with the app                         |
| audio         | Relates to audio and pronunciation functionality             |
| typing        | Relates to typing responses and validation of typed answers  |
| ui            | Fixes and improvements in the UI appearance or behaviour     |

This list was downloaded, and can be updated when necessary, using `gh label list`.

## Dependencies

- List only what must be finished before this work can start.
- List direct dependencies, not the whole chain.
- Use an ID where one exists. Use `#number` for an issue without an ID.
- An ID may refer to another issue spec here or to an issue listed in `bootstrap/issue-map.json`.
- Cycles are rejected. Do not write "Blocked by" in the body; the script adds it.

## Content

- One issue per file, small enough for one reviewable pull request.
- The body must stand alone on GitHub. Link to repository files with full `https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/...` URLs, because relative links break there.
- State only agreed behaviour. Ask about anything undecided, or list it under `## Open questions`.

## Running the script (maintainer only)

```sh
./docs/issues/import_issues.sh --dry-run   # always run this after editing; offline
./docs/issues/import_issues.sh             # publish to GitHub only when asked to
```

The dry run cannot check labels, milestones or the state of an issue. A real run checks them before changing anything.

Commit `issue-map.json` and `archive/` after a real run. A file left in this folder was not fully uploaded: fix the cause and run again.
 