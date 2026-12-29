# IDLE Design Musings

## UI features

### Navigation and actions

Use links to navigate to a page. Use buttons to perform an action, including opening a dialog.
Classify each control by what happens on the next tap.

Use one full-width row layout for lists across Study, Library, Settings and grammar selection.
Keep spacing, type, background and separators consistent. Put the primary label first and
secondary information, such as card counts or grammar, underneath. Make the whole row interactive.

| Next tap | Trailing cue | Example |
| --- | --- | --- |
| Open a page | › | Select a deck |
| Start a session immediately | ▶ | French travel |
| Choose a word for grammar practice | Choose | la tour |
| Open a dialog for another step | … | Restore backup |

Give each row an accessible name that explains its purpose, visible keyboard focus and a generous
tap target. Put secondary actions on a list item, such as Rename on a saved filter, behind a
separate … button beside the row. Keep destructive warnings explicit and use the danger colour for Purge local data.
Use standalone primary buttons for actions outside lists, such as Repeat previous and Start session.
Use toggle pills for short sets of choices and searchable checkbox lists for longer ones.

### Forms and page layout

Forms should be consistent in layout and styling.

Avoid expanding sections where possible as this hides information and reduces discoverability.

Disable unavailable actions, such as Save when nothing has changed. Offer Clear choice only when a dictionary entry has been chosen.

Use of dialogs/modals vs. in-place editing should be consistent.


Place each link where its purpose is clear. Give the main content visual priority and keep
secondary information visible and legible.

Keep navigation context in the header. On Add note and Edit note, use Cancel on the left and
Save on the right. Hide the footer during a session and on these two screens. Offer Delete note only
on Edit note, away from Save.

### Creating and managing decks

Keep creation actions at the top right and name what they create. Use **+ New deck** on Decks
and **+ Add notes** in Library and on individual deck pages.

**+ New deck** opens a dialog for a unique name, an optional description and two distinct
languages. Open the new deck after creation so the learner can add notes immediately.

Show the language pair and description above the notes. Keep **Rename deck** and **Delete deck**
visible on the deck page. Rename lets the learner change the name or description while the language
pair stays fixed. Disable Delete with an explanation while the deck contains notes. For an empty
deck, name it in a confirmation dialog and focus Cancel. Keep the reserved Default deck protected.

### Adding notes

Use the same **+ Add notes** header button in Library and on each deck page. It opens one choice
dialog with **Add a note** for manual entry and **Import notes** for a file. Keep both choices
together and omit separate import rows from these pages. Cancel closes the dialog in place.

In Library, let the learner choose the destination deck in either flow. From a deck page, show
that deck in the dialog and preselect it for both choices. Keep the destination visible and
editable before saving or importing.

### Session cards

Tap the card to reveal the answer and tap again to return to the prompt. Flipping never records
a grade. Reserve the grade row below the card from the start and enable it only on the answer side.
A second tap in the same place must never grade the answer. Give Again, Hard, Good and Easy
distinct colours and visible labels.

Keep Edit note, Bury for today, Suspend and Save filter (or the saved name) available on both
sides. Use a labelled × icon to end the session.

When a note needs a grammar decision, show a quiet **Grammar needs review** action below the
answer only. Use the same criteria as Library review (multiple matches, conflicting hints or a
removed entry). Keep it separate from the flip and grade controls. Reserve its space on the prompt
so a second tap cannot open the editor. Tapping the action opens Edit note without grading.
Cancel returns to the answer. Resolving the issue updates the answer and removes the action.

### Correcting a note during study

Use the same Edit note screen in Library and Study, including saved hints, dictionary choices
and Clear choice. Cancel preserves the note, queue, position and side. Save updates the note and
returns to the same side of the current card whenever the question still applies.

Keep recognition and production cards in their original order and show the corrected wording.
If a grammar question depends on a word that was changed or cleared, skip it without grading.
This includes the current question if it has become invalid. Continue at the next prompt or finish
if none remain. Explain the skipped count separately. Preserve all earlier grades and history.
New grammar questions can enter the next session. A change to a note’s meaning, tags or source
alone never invalidates its grammar questions.

### Prompt and answer formats

Give each piece of information its own line. Never append grammar cues, definitions or labels
to the main text. Use the deck’s target language for the card type and grammatical cues, and the
base language for the meaning. Keep interface instructions in the interface language.

| Position | Prompt side | Answer side |
| --- | --- | --- |
| Small heading | Card type | Same card type |
| Largest text | **Prompt** | **Answer** |
| Reminder | | *Original prompt* |
| Supporting text | *Meaning or grammar cues* | *Same meaning or grammar cues* |
| Gender, if the article hides it | | *Gender* |
| Context, if recorded | | *Context* |
| Quiet instruction | Tap to reveal the answer | Tap to see the prompt again |

Omit empty lines. Never reveal the translation on the prompt side of a recognition card.
Use the full noun with its definite article wherever the app presents a known noun. Match
the article to the language, number and case. On a Gender card, replace the article with
`___` in the prompt and its reminder. **Always show the meaning on both faces of a Gender
card.** The blank alone cannot distinguish a tower from a turn. When the article hides the gender,
as in *l’école*, name the gender on the answer. Show a note’s context as a quiet last line on the
answer only.

| Card type | Prompt (also the reminder) | Supporting lines on both faces | Answer |
| --- | --- | --- | --- |
| Wiedererkennen | das Haus | | house |
| Produktion | house | | das Haus |
| Reconnaissance | la tour | | tower |
| Production | tower | | la tour |
| Genus | `___ Lehrer` | teacher | der Lehrer |
| Genus | `___ Haus` | house | das Haus |
| Genre | `___ tour` | tower | la tour |
| Genre | `___ tour` | turn | le tour |
| Genre | `___ école` | school | l’école, then *Féminin* on the answer only |
| Plural | der Lehrer | teacher | die Lehrer |
| Plural | das Haus | house | die Häuser |
| Pluriel | la tour | tower | les tours |
| Deklination | die Stadt | Akkusativ<br>Singular | die Stadt |
| Deklination | das Haus | Dativ<br>Singular | dem Haus |
| Konjugation | sprechen | Perfekt<br>ich | ich habe gesprochen |
| Conjugaison | manger | Passé composé<br>je | j’ai mangé |
| Accord | petit | Féminin<br>Pluriel | petites |
| Adjektivdeklination | klein | Schwach<br>Dativ<br>Maskulinum<br>Singular | dem kleinen |

Use the same prompt layout in preview and study. Preserve what the learner typed in the editor.
Never duplicate an article, infer one from a translation alone or rewrite a phrase. For vocabulary,
respect the supplied article, explicit number hint and reliably plural forms. Otherwise assume
singular, even for *Lehrer*. Keep the saved wording when the article is uncertain.

Gender always tests the linked noun’s singular, even when vocabulary shows *die Lehrer*.
Omit Gender if the singular or its article is unknown. Keep gender hidden until reveal.

Plural shows the singular noun and reveals its accepted plural forms. Include the appropriate
definite article on both sides wherever applicable and reliably known. The article may be the
only difference. The Gender and Plural labels establish number, so omit separate number cues.

German noun Declension cards cover accusative, dative and genitive in each available number. Gender tests the nominative singular article and Plural asks for the nominative plural. Practise the case-specific article as part of the complete Declension answer. Keep both nominative cells in the reference table.

## Model

Decks contain Notes.

Sessions review Cards.

Sessions select Cards based on criteria set by "Learning Objectives" (LOs)

### Learning Objectives

Reviewing a deck practises recognition and production. A new learning objective can combine several
decks, note tags, word types and exercises. Show learners **what they can practise**. Keep the
dictionary match and card creation process out of the selection summary.

1. **Study material.** Open a searchable deck list showing language pairs and note counts. Include
   any selected deck. No selection means all decks. Show tags from those decks as toggle pills.
   Require every selected tag. Keep selected tags visible so a learner can undo an empty result.
2. **Word types.** Show Nouns, Verbs and Adjectives with counts of positively identified notes.
   Selecting Nouns alone can narrow recognition and production without asking for a grammar exercise.
   A tag, article or grammar hint alone does not establish a word type.
3. **Exercises.** Start with recognition and production selected. Offer grammar by word type and
   language. Show a refinement only when its exercise is active. Where the language supports an
   exercise but no selected word has a reliable example, show it disabled with zero questions.
4. **Preview.** Show the number of questions and participating notes, with prompts grouped by note.
   Show which word types the session covers. Keep the same criteria for Start, Repeat and saved filters.

| Word type | Exercises | Choices when available |
| --- | --- | --- |
| Nouns | Gender, plural, declension | Case for declension |
| Verbs | Conjugation | Tense |
| Adjectives | Agreement | Case and strength |

Tap a pill to select it and tap again to deselect. Show selection with a checkmark and colour.
Use × only for removing a tag while editing. With no word type or grammar restriction, recognition
and production include every matching note. Choosing a grammar exercise without an explicit word
type narrows the session to the word types practised.

**Grammar needs review** names words that need attention and explains why. For example, *tour*
may need a choice between *la tour* and *le tour*. Until that choice is made, it remains available
for ordinary vocabulary practice. Do not label it as a different word type or display a “linked” count.

### Notes

A Note consists of a target (the thing to learn) and base (what it means). It has a language pair: a target language
and base language.

A Note can have grammar hints (part of speech, gender, number, tense, etc). They help match a lexeme. Only an explicit number hint also guides vocabulary display. Show saved hints read-only on the Note. The user can delete a hint but cannot edit it. LOs are based on the lexeme attached to the Note, where it exists. A Note with no
attached lexeme can not participate in a grammar LO.

Notes may have tags to allow grouping into LOs. Use the same tag field on Add note, Edit note and Import notes.
Show each tag once as a removable pill inside the field. Enter or comma finishes a tag.
Accept pasted lists, ignore duplicates and include unfinished text on Save or Import.

A note can record context (a sentence or usage) and an optional Source for a particular encounter,
such as a page number, a conversation or a sign seen on a walk.

Notes do not have attributes related to LOs, card types, etc.

#### Import

A bulk import of Notes should allow tags to be set on all entries.

Grammar hints come from three sources:

1. an explicit grammar or part-of-speech field in the import file
2. an explicit label in the target text, such as *(m. pl.)* or *(adj.)*
3. wording in the target text that implies grammar, such as *die Schule*, *qc*, *jmd* or *sich*

Resolve them in this order:

* If explicit hints contradict each other, treat it as an error to correct. Reject the import file or block Save, as for
  an invalid hint, and show both values.
* If an explicit hint contradicts an implied one, the explicit hint wins.
* Otherwise accept all of them.

The same rules apply to labels and wording in Add note and Edit note. Save explicit hints on the Note. Work out
implied hints from the text and never store them.

#### Lexemes

A lexeme is automatically linked if exactly one lexeme matches the Note's target text plus any explicit or implied
grammar hints. Check when importing and when saving a Note. If the lexicon is unavailable, check again when the app
starts or the connection returns, so that being offline only delays the link.

Never relink a Note the user has explicitly unlinked until its target text or hints change. Keep existing links.

If the target text matches but the grammar conflicts, do not link, even if there is only one possible lexeme. For
example, *le maison* stays unlinked. The Note itself can still be saved or imported.

If multiple lexemes match, show a short list of choices under Grammar.

If a lexeme matches the target text, but conflicts with the grammar hints, the user may correct the text, delete the wrong hint
or choose the lexeme. Choosing it also deletes the saved hints it contradicts. Show which hints will go before saving.
A linked Note never keeps a conflicting saved hint.

If a linked lexeme is removed from the lexeme source, the Note should be flagged and the user given the choice to unlink

Use the same word choices and grammar labels in two places:

* from the Note itself
* A review screen exists in the library section listing all reviewable lexemes (unlinked
  Notes with any match, conflicting grammar hints, removed lexemes).

### Decks

Decks are a collection of Notes, all sharing the same language pair.

A deck’s optional description explains its purpose and shared sources. For example, “Vocabulary for
getting around Paris, from French for Travellers, units 1–4.” Record this once on the deck. Leave
Source blank on individual notes unless there is something specific to add. Changing the description
leaves every note’s Source intact.

Decks are named. When a Note is created or imported, it must be assigned to a Deck.

If no decks exist when adding or importing Notes, a new deck must be created.

Use [Add notes](#adding-notes) in Library or on a deck page for bulk import.

Decks do not have attributes related to LOs, card types, etc.

### Settings

* show saved values in Theme and Session defaults rows
* edit each row in a dialog with Cancel and Save, keeping both session limits together
* backup/restore/purge
* App info, version, Lexicon info, etc.
