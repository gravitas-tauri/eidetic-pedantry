# Practising inflected forms

Status: current. [Implementation](implementation.md).

## Purpose

A learner practises [**grammar cards**](../../glossary.md#grammar-card) by choosing a [**learning objective**](../../glossary.md#learning-objective) in Study. For example, selecting the present of *aller* includes the supported subjects with reliable answers.

## R1 — Reference and practice

The [inflected forms table](../viewing-inflected-forms/behaviour.md) is read-only. Choose material and grammatical groups in [Study](../study-session/behaviour.md#new-learning-objective). Review decks selects only [**recognition**](../../glossary.md#recognition) and [**production**](../../glossary.md#production).

## R2 — Create cards together

Preview writes nothing. At the start of a matching [**session**](../../glossary.md#session), create [**missing cards**](../../glossary.md#missing-card) together from [available forms](../generating-inflected-forms/behaviour.md). Missing evidence, conflicting grammar or a mismatched [**lexeme link**](../../glossary.md#lexeme-link) prevents creation. A failed batch leaves no partial results. Retry with the same criteria.

## R3 — Reuse the same question

A [**note**](../../glossary.md#note), [**card type**](../../glossary.md#card-type), [**lexeme**](../../glossary.md#lexeme) and [**feature key**](../../glossary.md#feature-key) identify one **grammar card**. Alternatives share a schedule. Two **notes** linked to the same **lexeme** have separate schedules. Deleting one **note** removes its [**cards**](../../glossary.md#card) from use and retains logged [**reviews**](../../glossary.md#review).

## R4 — Study

Reuse matching **grammar cards** for the active **lexeme link**, including those restored with historical choices. A different **lexeme** cannot inherit progress. Restoring the original link restores access to the same schedules. Apply [settings](../changing-settings/behaviour.md), suspension, burial and [scheduling](../scheduling/behaviour.md). Keep the running [**queue**](../../glossary.md#queue) fixed.

## Decisions

Use the stored [**prompt**](../../glossary.md#prompt) and accepted [**answers**](../../glossary.md#answer) to preserve learned wording across dictionary refreshes. Regeneration and correction are separate work. [Restore](../restore-backup/behaviour.md) rejects conflicting identities to protect both histories.

## Acceptance examples

| Rules | Given | Expected |
| --- | --- | --- |
| R1 | Open *avoir* in the Library offline. | Read the forms without controls or writes. Review decks excludes all conjugations. |
| R2 | Two windows start the same objective. | Each available form gets one **card** per **note**. Retry after an interruption creates no duplicates. |
| R3 | *travail* has two plurals. | One **card** accepts *travaux* and *travails*. |
| R3, R4 | Relink a studied **note**, then restore the original link. | The original schedule and any suspension survive. |
