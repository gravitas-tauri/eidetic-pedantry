---
update: #120
base: f6bd6c2f631472ddab0248ab97ebb6d4d90e2f00513aa5201f382aadaedb203b
title: Make German lexicon warnings actionable and recover missing verb forms
labels: bug
phase: 
depends-on: 
---

A maintainer running `npm run lexicon:update -- de` needs to see which German inflections the lexicon genuinely lacks. Repeated forms currently obscure useful gaps, and some forms marked as proscribed reach the lexicon without that warning.

This changes the German extraction introduced in #119 and the update report from #23. See the [lexicon update and coverage rules](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/implementation.md).

## Evidence

The 2026-10-01 English Wiktionary extract produced 123,521 unmapped German form occurrences. The audit compared spellings with the corresponding lexeme and grammatical feature, including forms recoverable from adjective stems.

| Audit classification | Occurrences |
| --- | ---: |
| Already recorded | 114,076 |
| Recoverable from adjective stems | 830 |
| Proposed exclusions, including 6,121 noun counterparts and 1,976 diminutives | 8,464 |
| Verb forms worth checking | 127 |
| Deferred singular counterparts and qualified adjective forms | 24 |

The 127 occurrences represent 113 distinct candidates across 68 verbs after matching summaries to forms with an explicit *es*. They include 68 preterites, 16 Konjunktiv I forms, 16 Konjunktiv II forms and 13 present-tense forms. These are candidates for review, not verified additions or targets for future dumps.

Separately, 11 past-tense spellings marked as proscribed in source summaries also appear in published conjugation tables. Examples include *likete* and *timete*.

## Behaviour

- Keep German-specific rules in the [German language pack](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/src/core/grammar/de/index.ts).
- Suppress a redundant warning only after checking the same lexeme, spelling and grammatical feature across merged source entries. A matching spelling in another tense or degree does not establish redundancy.
- Recognise predicative adjectives already represented by the lemma, comparative, superlative or recorded stems. Keep unexpected variants visible.
- Treat counterpart nouns, diminutives, metadata and compound constructions as deliberate exclusions. Keep genuinely unknown tag combinations in the existing grouped warning report.
- Recover supported impersonal verb forms with an explicit *es* and no person tag. Use reliable principal-part summaries to fill gaps without overwriting recorded variants or inventing a full conjugation.
- Keep proscribed spellings out of unqualified published forms, including when a separate table repeats the spelling without its qualifier. Report unresolved conflicts for review.
- Preserve the updater's existing failure handling. A failed update leaves the published lexicon intact.

## Acceptance criteria

- [ ] A fixture with four predicative occurrences of *schön* produces no redundant warnings. A distinct unsupported spelling still appears in the report.
- [ ] A past summary matching the recorded preterite is suppressed. A match only in the past participle does not suppress a missing preterite.
- [ ] Fixtures for *es hagelt* and *es trifft zu* preserve the impersonal construction and the separated prefix. No first- or second-person forms are inferred.
- [ ] A reliable summary supplies missing *stolzierte*. A conflicting summary such as *einkellern → munterte auf* cannot replace *kellerte ein*.
- [ ] A proscribed summary and an unqualified table entry for the same spelling and feature produce the same result in either input order. Valid alternatives survive.
- [ ] A mixed fixture checks published forms and warning totals together. Deliberate exclusions contribute zero warnings, unknown tags group regardless of order, and a fully accounted-for fixture emits no unmapped-form warning.
- [ ] Rebuild from the same local dump and report before-and-after warning counts by category, forms recovered, forms removed and unresolved examples. Check stable lexeme IDs and byte-identical output on repeat runs.

## Out of scope

- Drill generation (#24), new lexical relationships, or changes to French extraction.
- Adding the 18 singular counterparts or six qualified adjective forms identified by the audit.
- Changing the published format to store usage qualifiers or suppressing all warnings to meet a numerical target.

## Open questions

- What evidence makes a principal-part summary reliable enough to publish automatically? Proposed rule: require an unambiguous grammatical feature and no contradictory evidence. Leave uncertain cases in the report.
- How should an explicitly standard use be handled when another source entry marks the same form as proscribed? Proposed rule: flag the conflict and withhold the disputed form pending review.

