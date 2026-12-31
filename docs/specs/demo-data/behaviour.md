# Demo data

Status: current. [Implementation](implementation.md).

## Purpose

Developers need a realistic synthetic library for demonstrations and phone screen reviews without touching a learner's data.

## R1 — Isolated, resettable data

Each development app launch starts with a fresh demo library. Changes made during a demonstration are discarded on the next launch. Demo storage and repeat selections are separate from ordinary learner data; production builds do not load demo data. Screenshot generation uses the same sample content in an isolated browser session.

## R2 — Sample content

The library has four [**decks**](../../glossary.md#deck), each with 20 words: German to English verbs, German to English travel, French to German school and French to English travel. The German verbs deck contains only verbs, none duplicated in German travel. Travel includes verbs, nouns and adjectives. Both travel decks have a travel tag and school has a school tag.

The library contains saved study filters for travel, school and verbs, and the last selection is school. Travel covers recognition, production, gender and plural; school covers French adjective agreement and available present and passé composé conjugations; verbs covers conjugations. French adjective cases and simple past are not supported by the current language pack.

German verbs has a description and the Verbs [**saved filter**](../../glossary.md#saved-filter) explicitly selects verbs.

Synthetic reviews span the preceding two weeks and contribute to schedules and statistics.

## Decisions

Resetting demo data is intentional and affects only demo storage. The existing language pack determines available grammar rather than introducing new language rules for a fixture.

## Acceptance examples

| Rules | Given | Expected |
| --- | --- | --- |
| R1 | A learner has existing data | Development launch and screenshot generation leave it unchanged. |
| R1 | A demo note is edited | A fresh development launch restores the original sample. |
| R2 | A fresh demo launches | Four decks contain 20 words each, and travel, school and verbs filters are saved with school as the last selection. |
| R2 | Open German verbs and edit the Verbs **saved filter** | The **deck** description reads “Everyday actions at home and at work.” Only Verbs is selected under Word types. |
| R2 | Statistics are opened | Reviews from the preceding two weeks are available. |