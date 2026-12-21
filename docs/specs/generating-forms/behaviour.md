# Generating inflected forms and drill cards

Status: planned. Issue: [FD-19 #24](https://github.com/gravitas-tauri/eidetic-pedantry/issues/24). Design: [implementation](implementation.md).

## Purpose

Alex wants to practise French grammar from a linked word without typing out conjugations. The lexicon supplies facts about the word. The French language pack uses those facts to answer two questions. What is the requested inflected form? What could Alex be asked, and which answers count?

For example, the saved lexeme for *manger* supplies *mangé* and identifies *avoir* as its auxiliary verb. The pack combines *ai* and *mangé* to give *ai mangé*. For “manger · passé composé · j’___”, the answer is “ai mangé”.

FD-19 covers the results handed to [viewing inflected forms](https://github.com/gravitas-tauri/eidetic-pedantry/issues/40) and [choosing forms and saving drill cards](https://github.com/gravitas-tauri/eidetic-pedantry/issues/41). Those stories own the controls and presentation. [Regeneration](https://github.com/gravitas-tauri/eidetic-pedantry/issues/42), [corrections](https://github.com/gravitas-tauri/eidetic-pedantry/issues/43), grading and scheduling are separate.

## Where it fits

Alex starts with a [linked note](../linking-notes-to-lexemes/behaviour.md). The journeys describe the part of each task that uses the language pack. Quoted questions are the content handed back to the task. There is no separate screen or save action here.

```mermaid
flowchart TD
  J1s1["J1.1 Request inflected forms"] --> J1s2["J1.2 Read the saved lexeme"]
  J1s2 -->|missing or mismatched link| E1["E1 Word unavailable"]
  J1s2 --> J1s3["J1.3 Supply inflected forms"]
  J1s3 -->|unsupported request| E2["E2 Outside the pack"]
  J1s3 -->|insufficient evidence| E3["E3 Missing or ambiguous data"]
  J1s3 --> J1s4["J1.4 Return to viewing forms"]
  J1s4 --> J2s1["J2.1 Choose features"]
  J2s1 --> J2s2["J2.2 Resolve the selection"]
  J2s2 -->|link changed| E1
  J2s2 -->|unsupported request| E2
  J2s2 -->|insufficient evidence| E3
  J2s2 --> J2s3["J2.3 Return questions to card selection"]
  E2 -->|supported remainder| J1s4
  E2 -->|supported remainder| J2s3
  E3 -->|available remainder| J1s4
  E3 -->|available remainder| J2s3
  E1 --> End["End request in the originating task"]
  E2 -->|none supported| End
  E3 -->|none available| End
```

## Journey J1 — Find a compound tense offline

**Who and when.** Alex has one French note linked to the verb *manger*. The device is offline. Alex has no note for *avoir*.

**Start.** Viewing inflected forms for the linked note.

1. **Person** requests the first person singular of the passé composé.
2. **App** reads the target language, the link and the saved lexeme for the verb *manger*.
3. **App** takes *mangé* and the choice of auxiliary verb from the saved lexeme. The French pack supplies *ai* for the selected person and number.
4. **App** returns “ai mangé” with its grammatical features and the subject “j’” for display as “j’ai mangé”.

**End.** Alex stays in the task of viewing forms. Nothing is saved.

**Paths that leave this journey:** E1 (J1.2), E2 and E3 (J1.3).

## Journey J2 — Practise all six persons of avoir

**Who and when.** Alex has one note linked to the verb *avoir* and wants six questions.

**Start.** Choosing inflected forms to practise for that note.

1. **Person** selects the present indicative, all three persons, singular and plural.
2. **App** checks the link and resolves the six selections against the saved lexeme using the same rules as J1.
3. **App** returns six questions in the order below. Each answer fills only the blank.

| Question | Answer |
| --- | --- |
| avoir · présent de l’indicatif · j’___ | ai |
| avoir · présent de l’indicatif · tu ___ | as |
| avoir · présent de l’indicatif · il ___ | a |
| avoir · présent de l’indicatif · nous ___ | avons |
| avoir · présent de l’indicatif · vous ___ | avez |
| avoir · présent de l’indicatif · ils ___ | ont |

**End.** Alex is still choosing drill cards. The questions are ready to use. No card, schedule or review exists as a result of this request.

**Paths that leave this journey:** E1, E2 and E3 (J2.2).

## Exception paths

### E1 — Word unavailable

- **Branches from:** J1.2, J2.2. **When:** The note has no active link to the requested lexeme, the saved copy is missing or its language differs from the target language.
- **Path:**
  1. **App** returns “Linked word unavailable” without looking up a replacement by spelling.
- **Ends:** The request ends in the originating task with no results and no writes.

### E2 — Outside the language pack

- **Branches from:** J1.3, J2.2. **When:** The language has no pack or a selection falls outside the supported combinations below.
- **Path:**
  1. **App** identifies each affected selection as “Not supported” and retains the supported selections.
- **Ends:** Available results go to J1.4 or J2.3. With none, the request ends in the originating task. Nothing is saved.

### E3 — Missing or ambiguous data

- **Branches from:** J1.3, J2.2. **When:** A supported selection lacks a usable form or requires a grammatical choice the data cannot resolve.
- **Path:**
  1. **App** identifies the selection as “Form unavailable” and gives the reason, for example “Missing past participle” or “Auxiliary verb unclear”.
  2. **App** omits that question and retains every independently available result.
- **Ends:** Available results go to J1.4 or J2.3. With none, the request ends in the originating task. Nothing is saved or fetched.

## Reference

### French language pack

The following table defines the proposed first release. Each row gives the question and its complete answer. The pack offers only features that apply to the part of speech. An empty selection produces an empty result.

| Selection | Source and rule | Example question → accepted answers |
| --- | --- | --- |
| Noun, definite article, singular | Use *le* for masculine, *la* for feminine and *l’* before a known vowel sound. Both genders allow both articles before a consonant. | ___ chat → le |
| Noun, plural | Use every recorded plural, including a plural identical to the lemma. A plural-only noun has no singular-to-plural question or singular article. | travail · pluriel → travaux, travails |
| Adjective, agreement | Use the masculine singular lemma as the starting point. Request feminine singular, masculine plural or feminine plural. Use a shared plural for either gender. | heureux · féminin pluriel → heureuses |
| Verb, present indicative | Take the recorded form for the person and number. Use the six subjects in J2. | avoir · présent de l’indicatif · nous ___ → avons |
| Verb, reflexive present indicative | For a verb tagged reflexive, put *me, te, se, nous, vous, se* respectively before the recorded plain form. A reflexive-only form already contains its pronoun. | se laver · présent de l’indicatif · nous ___ → nous lavons |
| Verb, passé composé with *avoir* | For a plain verb with *avoir* as its sole auxiliary verb, combine the corresponding present form in J2 with each recorded past participle. | manger · passé composé · j’___ → ai mangé |

For verbs with both uses, show the reflexive infinitive in reflexive questions. For reflexive-only verbs offer only reflexive questions. Use *j’*, *m’*, *t’* and *s’* before a vowel sound. The subject belongs to the prompt. A reflexive pronoun belongs to the answer. Where spelling alone leaves elision uncertain, such as initial *h*, use E3 for the affected selection. An elided article tests the article alone and conveys no gender.

Missing plurals, agreement forms and conjugations stay unavailable. The pack never fills a gap by adding a likely ending. Missing or multiple auxiliary verbs give E3 for the compound tense. Compounds with *être*, reflexive compounds, other tenses and moods, comparisons and grammatical cases fall under E2.

### Questions and answers

- One question covers one lexeme, drill and combination of grammatical features. Repeating a selection returns it once. Two persons with the same spelling still give two questions.
- Keep all distinct written answers in lexicon order, including accents. One question may have several answers. Never combine different lexemes that share a spelling.
- Return groups in table order, agreement forms in the order listed and verbs in J2 order. The order of selection makes no difference.
- Use the saved copy even when the lexicon marks the word as removed, as specified by [linking E14](../linking-notes-to-lexemes/behaviour.md#e14-linked-lexeme-no-longer-in-the-lexicon). A fresh request uses the latest saved copy. A changed answer alone leaves the question's identity intact.
- Generation is read-only and works offline. Leaving the task discards its temporary results. Notes, links, saved lexemes, cards and review history remain unchanged.

## Decisions

- French comes first because the app ships a French lexicon. Each language chooses its own applicable features and rules.
- The six present forms of *avoir* travel with the pack so practising *manger* never depends on linking a second note.
- The first compound tense avoids agreement that depends on sentence context. A bare verb cannot supply that context.
- A question tests a grammatical choice. Giving each alternative spelling its own card would repeat the same prompt and split its review history.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | Offline, with only *manger* saved, return *ai mangé* and display *j’ai mangé*. No lookup or write. |
| 2 | J2 | Select all six persons in reverse order and repeat *nous*. Return exactly the six rows in J2. No scheduled cards. |
| 3 | J1, J2 | *travail* gives one plural question with *travaux* and *travails*. *chat* takes *le*. *heureux* gives *heureuses* for feminine plural. |
| 4 | J2 | *se laver* gives *nous lavons* after the subject *nous*. A reflexive-only form *me fie* remains *me fie*. |
| 5 | J2 | Two persons with identical answers remain distinct. Refreshing one answer preserves its question identity. |
| 6 | E1 | Unlink or switch from the verb *manger* to the noun before generation. No verb questions or automatic relinking. A missing saved copy has the same outcome. |
| 7 | E2 | A language without a pack gives no questions. Selecting present and passé composé for *aller* returns the present and marks the compound unsupported. |
| 8 | E3 | Remove the past participle or supply two auxiliary verbs. The compound is unavailable and the present remains usable. A missing plural alone gives no plural question. |
| 9 | J1, E3 | A known vowel sound gives *l’*. An unresolved initial *h* leaves the article unavailable without suppressing a recorded plural. |
| 10 | J1, J2 | Mark the saved lexeme as removed from the lexicon. Its forms remain usable until the link changes. Leaving either task writes nothing. |

## Open questions

1. **French coverage.** Is the table enough for FD-19? Proposed answer — start with these six rows. Expand to other recorded simple tenses before tackling compound agreement.
2. **Article or gender?** Should *l’* also prompt a separate gender question? Proposed answer — keep the article question and defer a separate gender drill.
3. **Alternatives.** Should one question accept every recorded alternative even where meanings differ? Proposed answer — yes for a grammar question without a meaning cue. The lexicon merges meanings. Align UC-16 with the glossary on one question per feature selection.
4. **Data quality.** How should suspect forms be handled? Proposed answer — correct verified errors at the lexicon source and test the published data. Avoid guessing from spelling at generation time.
