# Generating inflected forms and drill cards

Status: planned. [Implementation](implementation.md).

## Purpose

Someone learning *avoir* may recognise the dictionary entry and still need to practise *j’ai* or *nous avons*. [Linking a word](../linking-notes-to-lexemes/behaviour.md) to a [**note**](../../glossary.md#note) tells the app which word to use. Its [**saved lexeme**](../../glossary.md#saved-lexeme) and the rules of the language together determine which questions the app can answer about it.

The same results support viewing [**inflected forms**](../../glossary.md#inflected-form) and choosing which ones to practise. Displaying them and saving [**drill**](../../glossary.md#drill) [**cards**](../../glossary.md#card) are separate tasks. Regeneration, corrections, grading and scheduling are separate.

## From a dictionary entry to a family of inflected forms

The [**lemma**](../../glossary.md#lemma) is the dictionary headword. For the French verb *avoir*, the **lemma** is the infinitive. The linked [**lexeme**](../../glossary.md#lexeme) tells us which word we mean and records its grammatical properties and **inflected forms**.

A [**feature tag**](../../glossary.md#feature-tag) describes one grammatical property. Fix the [**mood**](../../glossary.md#tense--mood) at indicative and the **tense** at present. Two choices remain for *avoir* — [**person**](../../glossary.md#grammatical-person) and [**number**](../../glossary.md#grammatical-number). Each cell gives the subject followed by the **inflected form**.

| **Person** | Singular | Plural |
| --- | --- | --- |
| First | j’**ai** | nous **avons** |
| Second | tu **as** | vous **avez** |
| Third | il **a** | ils **ont** |

“Which form of *avoir* goes with *nous* here?” asks for the combination **indicative, present, first person, plural**. The [**feature key**](../../glossary.md#feature-key) for that combination is `ind.pres.1.pl`. The answer is *avons*. The subject *nous* supplies the clue.

## R1 — Which word supplies the evidence?

The **note**'s active [**link**](../../glossary.md#lexeme-link), the requested **lexeme** and the saved copy must identify the same word in the [**target language**](../../glossary.md#target-language). This distinguishes the verb *manger* from the noun *manger* even though the spelling is identical.

A missing or mismatched **link** or copy makes the whole request unavailable. The app never substitutes a word by spelling. A saved copy [marked as removed](../linking-notes-to-lexemes/behaviour.md#missing-or-removed-entries) from the [**lexicon**](../../glossary.md#lexicon) remains usable. Each request uses the latest saved copy.

## R2 — What identifies a question?

A **note**, **lexeme**, [**card type**](../../glossary.md#card-type) and **feature key** together identify one question. Alternative answers share a schedule in [Study](../study-session/behaviour.md#grammar-practice). Two **notes** linked to the same **lexeme** have separate schedules. The language and [**part of speech**](../../glossary.md#part-of-speech) determine the available choices.

For *Haus* in the dative singular, the [**article**](../../glossary.md#article) selection supplies *dem* for the table and the Declension answer without creating a separate card. The noun [**declension**](../../glossary.md#declension) **drill** accepts *Haus* and *Hause*. In [preview and study](../../idle-design-musings.md#prompt-and-answer-formats), the **declension** prompt shows *das Haus* with *Dativ* and *Singular* on separate lines. The full answers are *dem Haus* and *dem Hause*.

| Relationship | Example | Consequence |
| --- | --- | --- |
| Different features give the same spelling | *wir machen* and *sie machen* in the present indicative | First and third **person** plural remain separate questions. |
| One selection gives several spellings | The recorded plurals of *travail* are *travaux* and *travails*. | One question accepts both answers in recorded order. |
| An answer changes on refresh | A saved entry gains an alternative spelling. | The question keeps its identity. |

A question accepts each distinct nonblank answer once, preserving spelling and accents. There is no meaning cue to distinguish alternatives. Separate questions for each spelling would repeat the prompt and split the review history.

## R3 — How does the language pack obtain an answer?

| Source | Example |
| --- | --- |
| Recorded form | The saved entry for *avoir* gives *avons* for the four features above. |
| Grammatical rule | The neuter [**gender**](../../glossary.md#gender) of *Haus* and the German **article** table give *dem* in the dative singular. |
| Combination | The saved entry for *manger* identifies *avoir* and records *mangé*. The French pack supplies *ai*, giving *ai mangé*. |

The tables below use dots to separate inputs and arrows to point to generated forms. Preview and Study show each cue on its own line. For *manger*, both faces show *Passé composé* and *je* beneath the main text and any reminder. The prompt is *manger*. The answer combines the subject with *ai mangé* to give *j’ai mangé*. The [**auxiliary**](../../glossary.md#auxiliary-verb) forms travel with the [**language pack**](../../glossary.md#language-pack) so no second linked **note** or [**lookup**](../../glossary.md#lexeme-lookup) is needed.

An **article** is a separate grammatical choice. It can be available even when the noun's plural is missing. A missing recorded form never authorises guessing a likely ending.

## R4 — French selections

The table gives the group order for each **part of speech**.

| Selection | Rule | Question → accepted answers |
| --- | --- | --- |
| Noun, singular definite **article** | Before a consonant use *le* for masculine, *la* for feminine and accept both for a noun of both **genders**. Before a known vowel sound use *l’*, which gives no **gender** cue. | ___ chat → le |
| Noun, plural | Accept every recorded plural, including one identical to the **lemma**. A plural-only noun allows neither of these noun **drills**. | travail · pluriel → travaux, travails |
| Adjective, [**agreement**](../../glossary.md#agreement) | Starting from masculine singular, offer feminine singular, masculine plural and feminine plural in that order. Include shared plurals after any **gender**-specific plurals. | heureux · féminin pluriel → heureuses |
| Verb, present indicative | Use the recorded plain form for each **person** and **number**. A recorded form with a reflexive pronoun belongs only to the reflexive question. | avoir · présent de l’indicatif · nous ___ → avons |
| Verb, reflexive present indicative | Keep the expected pronoun when the recorded form already includes it, even in elided form. Add it to plain forms. Reflexive-only verbs offer only this group. | se laver · présent de l’indicatif · nous ___ → nous lavons |
| Verb, passé composé | Combine the corresponding present form of *avoir* with each past participle for plain use with *avoir* as the sole **auxiliary**. | manger · passé composé · j’___ → ai mangé |

Verb order is *je, tu, il, nous, vous, ils*. The corresponding reflexive pronouns are *me, te, se, nous, vous, se*. A reflexive question names the reflexive infinitive. The subject is a separate cue. The generated form includes the reflexive pronoun, so *je* + *m’aime* displays as *je m’aime*.

Elision depends on the next spoken word. Use *j’*, *m’*, *t’* and *s’* before a known vowel sound. An uncertain initial sound such as initial *h* leaves only the choices that depend on it unavailable. The same applies when alternatives need different subject spellings for a single blank.

Compounds with *être* and reflexive compounds are unsupported because **agreement** can require sentence context. Other **tenses** and **moods**, comparisons and [**grammatical cases**](../../glossary.md#grammatical-case) are outside this pack's coverage.

## R5 — German selections

For nouns, **article** selections precede **declension** selections. Both use the following **case** order, singular before plural. The **article** depends on **gender** only in the singular.

| **Case** | Masculine | Feminine | Neuter | Plural |
| --- | --- | --- | --- | --- |
| Nominative | der | die | das | die |
| Accusative | den | die | das | die |
| Dative | dem | der | dem | den |
| Genitive | des | der | des | der |

| Selection | Rule | Question → accepted answers |
| --- | --- | --- |
| Noun, definite **article** | Look up the **article** independently for formatting and reference. Only nominative singular supplies a Gender card. | Dative singular of *Haus* supplies *dem* in *dem Haus* |
| Noun, **declension** | Generate the recorded noun alone for each available non-nominative case and number. Retain the nominative plural for Plural and the reference table. Plural-only nouns omit all singular forms and use their plural lemma as the starting form. | Haus · Dativ Plural → Häusern |
| Adjective, **agreement** | Use the positive degree, strong, weak then mixed. Within each pattern use the **case** order above, then masculine, feminine, neuter singular and plural for each **case**. Accept complete phrases including determiners. | gut · schwach · Dativ Plural → den guten |
| Verb, indicative | Offer present, preterite, perfect, pluperfect then future I. Use recorded simple forms. Combine the sole **auxiliary** (*haben* or *sein*) in the present for perfect or preterite for pluperfect with each recorded past participle. Combine the present of *werden* with the infinitive for future I. | gehen · Perfekt · ich ___ → bin gegangen; gehen · Plusquamperfekt · ich ___ → war gegangen; gehen · Futur I · ich ___ → werde gehen |

German noun Declension cards exclude both nominatives. Gender tests the nominative singular article and Plural asks for the nominative plural. Keep both nominatives in the reference table. A plural-only noun has no Gender or Plural card.

Verb order is *ich, du, er, wir, ihr, sie*. A verb can have both plain and reflexive uses. Use the plain form where a plain use is documented, as for *machen*. For a reflexive-only verb with a known **case**, name the infinitive with *sich*. Keep exactly one pronoun immediately after the finite verb, before any separated particle or past participle. Exclude subordinate word order. In the perfect, replace the infinitive pronoun *sich* with the pronoun for the subject.

| **Case** | ich | du | er | wir | ihr | sie |
| --- | --- | --- | --- | --- | --- | --- |
| Accusative | mich | dich | sich | uns | euch | sich |
| Dative | mir | dir | sich | uns | euch | sich |

For example, *ich erhole mich* establishes the accusative for *sich erholen*. The other **tenses** give *ich erholte mich*, *ich habe mich erholt*, *ich hatte mich erholt* and *ich werde mich erholen*. A saved entry that records only the possibility of reflexive use cannot establish whether a bare answer is valid. Leave its questions unavailable until a refresh supplies that evidence. Missing or conflicting pronoun **case** for a required reflexive also leaves the question unavailable. Comparisons, other **tenses** and separate reflexive **drills** are unsupported.

## R6 — What happens when evidence is incomplete?

Check the word first. For a valid word, assess each requested selection independently.

| Outcome | Condition | Result |
| --- | --- | --- |
| Linked word unavailable | R1 fails. | No questions for the request. |
| Not supported | There is no **language pack** or the selection falls outside its coverage. | Identify the unsupported request or selection. |
| Form unavailable | A supported selection lacks evidence or requires an unresolved choice. | Give the reason and omit the question. |
| Available | The pack can determine the prompt and at least one answer. | Supply the grammatical selection, prompt, accepted answers and any subject. |

For example, *aller* with *être* alone is outside French compound coverage. Missing or conflicting **auxiliary** information instead leaves the choice unclear. With a supported **auxiliary** but no past participle, the reason is “Missing past participle”. The recorded present remains usable in all three **cases**.

## R7 — Ordering and invariants

- Asking for all applicable selections includes supported choices with missing evidence. Explicitly choosing none gives no results.
- Repeating a selection returns it once. Available questions follow pack order regardless of request order. For *avoir*, read down the singular column above, then down the plural column.
- Generation works offline and writes nothing. Leaving the task discards temporary results. **Notes**, **links**, **saved lexemes**, **cards**, schedules and review history remain unchanged.

## Acceptance examples

| # | Rules | Given | Expected |
| --- | --- | --- | --- |
| 1 | R1, R3, R4, R7 | Offline, only *manger* saved, first **person** singular passé composé | Subject *j’*, answer *ai mangé*. No **lookup** or write. |
| 2 | R2, R4, R7 | All six present selections for *avoir* in reverse order, *nous* twice | Six answers in order — *ai, as, a, avons, avez, ont*. Choosing none gives zero. |
| 2a | R2 | Two **notes** linked to *travail* with the same plural selection | Each has its own question and schedule. |
| 3 | R2, R4 | *travail* plural, *chat* **article**, *heureux* feminine plural | One plural question accepts *travaux* and *travails*. The **article** is *le* and the adjective is *heureuses*. |
| 4 | R4 | Reflexive *laver* with *nous*, *aimer* with *je*, reflexive-only *fier* with *je* | Answers *nous lavons*, *m’aime*, *me fie*. |
| 4a | R4 | Reflexive present with *je*, recorded as *me souviens* and *me repens* | Answers remain *me souviens* and *me repens*. |
| 5 | R2, R5 | First and third **person** plural present of *machen*, then refresh one answer | Two distinct selections initially accept *machen*. Both identities survive the refresh. |
| 6 | R1, R6 | Unlink, switch **lexemes**, change **target language** or lose the saved copy | Linked word unavailable. No questions or automatic relinking. |
| 7 | R4, R6 | No **language pack**, or *aller* with *être* alone | No questions without a pack. For *aller*, *vais* remains available and the compound is unsupported. |
| 8 | R3, R6 | Present recorded, but no **auxiliary**, two **auxiliaries** or a missing participle | Only the compound is unavailable. A missing noun plural likewise leaves the **article** independent. |
| 9 | R4, R6 | Singular **article** for *élève* and *héros* | *l’* for *élève*. Initial sound unclear for *héros*, whose plural remains *héros*. |
| 10 | R1, R7 | The **saved lexeme** is marked as removed but still linked | Same results as before removal. No change to stored data. |
| 11 | R3, R5 | *Haus* dative singular **article** and dative plural noun, *gut* weak dative plural | *dem*, *Häusern* and *den guten* respectively. |
| 12 | R3, R5, R6 | First **person** singular perfect of *gehen* and *machen* | *bin gegangen* and *habe gemacht*. With both **auxiliaries** recorded for one word, only its perfect is unavailable. |
| 13 | R5, R6 | Present, preterite and perfect of *sich erholen* with *ich* and recorded accusative | Accept only *erhole mich*, *erholte mich* and *habe mich erholt*. Unresolved reflexive use gives no bare answers. |
| 14 | R5, R6 | *spute mich*, *mich spute* and *sich gesputet* with *ich* | Accept only *spute mich* and *habe mich gesputet* for present and perfect respectively. A pronoun-first variant alone gives no present answer. |
| 15 | R5, R6 | *gehen* with *sein* and participle *gegangen*; *sich erholen* with accusative and *haben*; missing or conflicting **auxiliary** | Pluperfect gives *war gegangen* and *hatte mich erholt*; future I gives *werde gehen* and *werde mich erholen*. An unclear **auxiliary** prevents pluperfect but not future I. |
| 16 | R2, R3, R5 | Dative singular **declension** of *Haus* | Show *das Haus* with separate cues and accept *dem Haus* and *dem Hause* on one schedule. |
| 17 | R3, R4 | *manger*, passé composé, first person singular | Show *manger*, *Passé composé* and *je* on separate lines in preview and study. Reveal *j’ai mangé* above the reminder and cues. |
