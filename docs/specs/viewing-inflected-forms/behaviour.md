# Viewing inflected forms

Status: current. [Implementation](implementation.md).

## Purpose

A person inspecting a linked word can see its supported [**inflected forms**](../../glossary.md#inflected-form) without creating practice [**cards**](../../glossary.md#card). The [generation rules](../generating-inflected-forms/behaviour.md) determine which results and gaps are available.

## R1 — Open the forms

On Edit [**note**](../../glossary.md#note), a linked word offers **View inflected forms**. Opening it shows the word and its supported grammatical selections in the layouts below. Verb subjects appear in row headings rather than repeated in German answers; alternatives are all shown. **Hide inflected forms** closes the view. The action does not save the note or change the [**link**](../../glossary.md#lexeme-link).

| Word | Layout |
| --- | --- |
| German noun | Rows are nominative, accusative, dative and genitive. Columns are singular and plural. Keep both nominative cells regardless of which cases are available for practice. Each cell distinguishes the definite [**article**](../../glossary.md#article) and noun **inflected form**. |
| German verb | Rows are the subjects *ich, du, er / es, wir, ihr, sie*; columns are present, preterite, perfect, pluperfect and future I indicative. |
| German adjective | Separate tables for strong, weak and mixed [**declension**](../../glossary.md#declension), each with nominative, accusative, dative and genitive rows and masculine singular, feminine singular, neuter singular and plural columns. |
| French noun | Show the singular definite **article** and plural as separate labelled selections. |
| French verb | Rows are the subjects *je, tu, il, nous, vous, ils*; columns distinguish present indicative, reflexive present indicative and passé composé where supported. |
| French adjective | Rows are masculine and feminine; columns are singular and plural, for the supported [**agreement**](../../glossary.md#agreement) selections. |

Only selections supplied by the generator are displayed as generated answers or missing reasons. The German noun's nominative starting form is shown from the linked word with a subtle marker after the word and an accessible, visible explanation that it is the starting form (lemma); it is not presented as a generated answer. Other positions outside coverage are marked as not offered, not missing. Groups with no supported selections are omitted.

## R2 — Incomplete and unavailable data

Each supported selection without an answer shows its reason rather than a guessed form. Missing reasons are visually subdued relative to answers but remain readable, with at least 4.5:1 text contrast against their background; they are not conveyed by colour alone. An unsupported language or an empty result has an explanatory message. A missing or mismatched [**saved lexeme**](../../glossary.md#saved-lexeme) shows that the linked word is unavailable. A saved copy marked removed remains usable. A failed read offers retry. Changing or removing the link closes the viewer; reopening uses the latest saved copy. Leaving discards the view.

## R3 — Local and read-only

Viewing works offline using the saved copy. It makes no lookup and writes no notes, links, saved lexemes, cards, schedules or review history.

## Decisions

The table shows the selections supported by the generator, not a complete dictionary paradigm. The table is for reference only. It has no checkboxes, selection counts or save actions. Choose what to practise in [Study](../study-session/behaviour.md#grammar-practice).

## Acceptance examples

| # | Rules | Given | Expected |
| --- | --- | --- | --- |
| 1 | R1, R3 | Offline, a linked French verb with recorded present forms | Opening the table shows subjects and forms; no network request or data write. |
| 2 | R1, R2 | A noun with alternative plurals and a missing selection | Both alternatives and the missing reason are visible. |
| 3 | R2 | A removed saved word, a missing copy or a failed read | The removed word remains usable; a missing copy is unavailable; a failed read can be retried. |
| 4 | R2, R3 | The link changes or the person leaves | The old table closes and no data changes from viewing. |
| 5 | R1, R2 | German noun with a missing dative plural noun form but an available dative plural **article** | The dative/plural cell distinguishes the available article and the missing reason; the nominative starting form is labelled. |
| 6 | R1, R2 | German verb with present and preterite answers but missing perfect evidence | Subject rows and tense columns place each answer and each perfect reason in its own position. |
| 7 | R1 | German adjective with available weak dative plural | The weak table places the answer at dative/plural; strong and mixed have separate tables. |
| 8 | R1, R2 | French adjective with feminine singular and plural answers, and no masculine singular selection | Answers appear at their agreement positions; masculine singular is not offered, not guessed. |
| 9 | R1, R2 | French noun with an available **article** and plural; French verb with present and passé composé selections | The noun selections are distinct; the verb uses subject rows and supported tense columns. Missing reasons are subdued, readable and identified by text. |