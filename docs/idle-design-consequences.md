# IDLE design consequences

Discussion of [IDLE Design Musings](idle-design-musings.md), based on the current screens and [specs](specs/README.md). Try the [interactive mockup](design/idle/index.html) with sample notes. Open the file directly in a browser and refresh to reset.

**Adopt the distinction between going somewhere and doing something. Classify by what the next click actually does.** The most useful test is whether a learner could safely open the destination in another tab. Opening the purge page passes. Starting a session fails because it can create cards. Opening a dialog also fails because the dialog depends on the work underneath it.

The model has a similar useful distinction. A deck answers “Where did I put this note?” Study answers “What do I want to practise today?” The biggest change would be making those answers independent for imported and older notes too.

## Which links break the rule?

I found no ordinary route link that needs a third category. The awkward cases are commands presented as destinations, destinations presented as commands, and controls for making a choice. The last group deserves its own visual treatment even though it stays on the page.

| Where | What happens today | Recommendation |
| --- | --- | --- |
| [Library header](../src/app/AppHeader.vue), [empty Stats](../src/modules/stats/StatsPage.vue), [empty Study](../src/app/StudyPage.vue) | + Add and Add a note lead to the same page. The first two are links styled as primary buttons. Study uses a button and a router call. | Use the same + Add notes button in Library and on individual decks. Its dialog offers two destination links. Empty Study and Stats can still link directly to manual entry. |
| [Study](../src/app/StudyPage.vue) | View stats looks like a button. Start session can create missing grammar cards and fixes a queue. Both change the screen. | Give Stats a destination cue. Reserve the primary button for Start session. End session and Done are buttons because they finish local work. |
| [Library](../src/modules/note-list/NoteListPage.vue), [session](../src/app/StartSession.vue) | Library Edit is a route. Delete beside it opens a confirmation. During study, Edit note temporarily replaces the card in the same session. | Keep the first as a link and the other two as buttons. Show “Return to session” where the learner could otherwise expect Library. Preserve the queue and position. |
| [Library link status](../src/modules/lexicon/LibraryLinks.vue) | Link words and Check links go to the same page. Retry actually runs a check. Suggestions can take precedence over the flagged link label. | Use one “Review grammar” row showing counts for ambiguous matches and problems together. Show unchecked notes and Retry separately. “Choose” belongs inside the review. |
| [Data](../src/app/DataPage.vue) and [recovery](../src/App.vue) | Back up data, Restore backup, Import notes and Purge local data open pages. On the purge screen with unavailable storage, Back up data becomes a button that only explains why backup is impossible. | Keep destination rows with descriptions. Show the storage explanation immediately. Give the purge destination a warning and reserve the destructive button for confirmation. Keep recovery links available after purge. |
| Cancel, Back and Save | Purge Cancel is a link to Data. Dialog Cancel closes the dialog. Editor Cancel can abandon a draft. Saving may return to a session. | Label a pure return “Back to Data”. Use buttons for dismissal, discard and save. A subsequent redirect does not change the command. Keep draft and pending-write guards on every exit. |
| Tags, objectives, filters and expandable summaries | Selecting a tag changes a selection. Expanding a summary reveals information. Neither takes the learner away or commits work. | Use labelled inputs with visible selection state and native disclosures. A displayed tag is text. Give a removable tag a button named for the tag. |

A dialog can feel like a destination, especially on a phone. Use a button when opening it, give it a title, move focus inside, support Escape and return focus to the opener. If someone needs a bookmark, browser history or a long multi-step task, give it a page. A file chooser also needs a labelled input or button. Choosing a file should lead to preview without committing anything.

**Use the [same row layout](idle-design-musings.md#navigation-and-actions) for destinations and actions.** In Study, “Select a deck” ends in › and opens a list. “French travel” ends in ▶ and starts a session. The same deck in Library ends in › because it opens the deck. Put counts and criteria under the label. Use “Choose” for a grammar choice and … for a dialog. Keep Repeat previous as a standalone primary action.

## What changes on a phone?

- **Header and footer.** The [current frame](specs/app-navigation/behaviour.md) already puts tabs at the bottom below 768 px and hides them during study. Wider screens put tabs in the header. Hide area navigation on Add note and Edit note at both widths. Save and Cancel are the only in-app exits. Retain the storage-error and purge exceptions, and restore tabs on the session summary. Check the last field stays reachable with the keyboard open.
- **Editing.** The header currently allows one action. The mockup uses × for Cancel on the left, a centred title and ✓ for Save on the right. This follows the placement in [Apple’s single-view sheet guidance](https://developer.apple.com/design/human-interface-guidelines/sheets). Use accessible names, tooltips and 44 px targets. Check that learners expect the tick to save and the cross to cancel. Keep the header Save connected to the form so keyboard submission follows the same validation and busy checks. Save and Cancel return to the originating Library or deck page. Only Save commits the note. Session Edit returns to the same side of a valid card. See [corrections during study](idle-design-musings.md#correcting-a-note-during-study).
- **Content.** Put deck and language pair above target text and meaning. Show existing tags as pills with a simple entry field, then context and source. Preserve multi-word tags and pasted lists. Show the linked word and any conflict without expanding [note details](../src/modules/note-edit/NoteDetails.vue). Use spacing and weight first for hierarchy. Keep essential instructions and errors legible in both themes.
- **Disclosure.** Keep anything that changes the next decision visible. On import, show the destination, number to add, duplicate count, changed interpretations and blocking errors. Let people expand a long row-by-row audit. The same applies to suspended cards and inflection tables. Revealing an answer is part of recall practice. Always showing it would defeat the exercise.
- **Availability.** Disable unchanged Save and repeat submissions. Compare the effective draft including pending link choices, so harmless whitespace cannot enable Save and a link-only change can. Keep validation reasons visible. When no word is selected, offer the available choices. Show Clear choice only after a selection. If a pair of fixed controls helps orientation, disable Unlink alongside that explanation.

Use inline editing for a short change such as renaming a deck, a page for a whole note or import, and a dialog for a confirmation such as deleting a note. Avoid a second modal over the first. Keep Delete away from Save.

## What changes in the model?

### Separate the material from the question

Keep the [glossary](glossary.md) distinction between a learning objective and a saved filter. Let the learner save “Travel verbs” once with decks, tags and objectives. Review decks can remain a shortcut for recognition and production. Two filters that select the same card should share its schedule. Count that card once even if two criteria select it. Show eligible, due and new counts before Start, with reasons for exclusions.

The [Study mockup](design/idle/index.html?screen=study) offers four starts. Repeat previous reuses the last criteria against the current notes. Choosing a deck or saved filter starts it in one tap. New learning objective previews counts as you choose decks, tags and questions, with an optional Save as filter before starting.

**Word types and exercises.** The [objective mockup](design/idle/index.html?screen=objectives) lets the learner choose Nouns for vocabulary alone. Selecting Nouns and Verbs with Recognition and Conjugation gives recognition for both types and conjugation for verbs. Without an explicit word type, grammar exercises narrow vocabulary to their classes as in the [Study spec](specs/study-session/behaviour.md#new-learning-objective). The explicit word type filter is a design proposal.

**Explain omissions in ordinary language.** A learner who recorded *tour* as “tower” may know it is a noun. The app still needs to know which word to practise. “Grammar needs review” lists the affected words and explains ambiguous matches and conflicting hints individually. Choosing *la tour* in Edit note makes it eligible for noun practice. An identified verb with no supported compound tense still counts as a verb.

**Use relevant language coverage.** For example, combining French verbs and German nouns should offer accusative, dative and genitive for German noun declension and French tenses for conjugation. The mockup uses sample questions to illustrate availability. The production version would need to count actual eligible forms from the language packs and saved words.

[Manual capture](specs/note-editing/behaviour.md) already creates both directions. [Import](../src/modules/note-import/NoteImportPage.vue) still asks for card types when creating a deck. Recognition and production are the two default note cards everywhere. Remove the import choice and ignore legacy deck defaults. There is no override on a deck, note, import or settings screen. Objectives select what to practise. They never configure the default cards.

Preview writes nothing. At session start, create missing cards for the selected directions automatically, following the [grammar card rules](specs/study-session/behaviour.md#grammar-practice). For example, an older note has only recognition. A recognition session leaves it alone. Review decks creates production once and reuses recognition with its existing schedule. Suspended and buried cards still exist. Preserve their state, handle concurrent starts without duplicates and keep old backups readable.

### Use hints to eliminate decisions

Look up the target text and narrow the candidates using the available hints. **Exactly one compatible match links automatically**, including on import. No opt-in, confirmation or review stop. For *tour* without hints, offer both candidates. Feminine selects *la tour* and masculine selects *le tour* immediately. Grammar practice uses the linked lexeme. Hints have no further role in selection or generation. This changes today's explicit grammar and conflict checks.

Use **Grammar** on screen and keep *lexeme* as the technical term. In Add and Edit, show short lists directly under the target and meaning. One tap selects the word. Skip the hint field during manual entry. On imported notes, show the supplied hints first, then the linked word or choices. Keep those labels distinct even when the values agree.

Use **word · part of speech · grammatical features** as a house style. Omit unknown fields. For example, an imported gender alone reads **tour** · feminine. The linked entry reads **la tour** · noun · feminine. For an inflected verb, show **gehabt** · verb · past participle of **haben**. The labels follow the dictionary treatment of [tour](https://dictionary.cambridge.org/dictionary/french-english/tour) and [haben](https://dictionary.cambridge.org/dictionary/german-english/haben). The separators are a layout choice.

- Share one chooser between Add, Edit and Library review for multiple matches, conflicts and removed entries. A conflicting candidate can be chosen explicitly. With no candidate, keep the note unlinked. With lookup unavailable, save offline and retry when possible.
- I would respect a deliberate Unlink until the text or hints change or the learner requests another lookup. Otherwise the next background check could immediately reverse it.
- Make the save boundary explicit. In Edit, stage the choice until Save. In Library, apply the decision immediately with Undo and advance to the next case. Today [Edit](../src/modules/note-edit/NoteEditPage.vue) can save the note and fail to save the link. Retain a clear retry for that partial success. Cancel must never imply that an already saved change will roll back.
- On lexicon removal, flag the saved copy, keep it usable offline and offer Keep, Change or Unlink. Preserve prior reviews. Relinking to a different word must never transfer mastery. Returning to the original word should recover its schedules. See [lexeme linking](specs/linking-notes-to-lexemes/behaviour.md).

### Corrections and card wording

The mockup departs from [Correct a note during study](specs/study-session/behaviour.md#correct-a-note) by allowing the full Grammar controls during review. Keep question identity separate from display text. A vocabulary card reads the corrected note and shows the article from the chosen noun. A grammar question belongs to a particular dictionary entry. Replacing that entry cannot transfer the old question’s grade or schedule to the new word.

For example, correcting *la tour* to *le tour* updates the recognition reminder and production answer immediately. Skip the old gender and plural questions even if the plural looks identical. The next session can select questions for the corrected word. On a gender card, `___ tour` needs the meaning directly underneath it. *Tower* calls for *la tour* and *turn* calls for *le tour*. Keep the meaning visible after reveal so the learner can check the distinction. The [format table](idle-design-musings.md#prompt-and-answer-formats) gives examples for each objective.

### Deck descriptions and note sources

The [Decks mockup](design/idle/index.html?screen=decks) keeps creation in the header. **+ New deck** creates a container. **+ Add notes** on an individual deck fills it. Rename and Delete sit on the deck page so the learner sees the description and note count before making a change.

Use Description for a shared purpose or source, such as a course book and unit range. Use Source on a note for the particular page or encounter. Editing a deck description should never populate or overwrite individual sources. Before implementing, specify how optional descriptions survive event replay and backup restore, including older decks without a description.

### Move import closer to the deck

Keep [the + Add notes dialog](idle-design-musings.md#adding-notes) available even in an empty Library. It costs one extra tap for manual capture and makes file import discoverable in the same place. Carry the originating deck into both forms and show the destination in preview. If it disappears, ask for another instead of silently falling back. Let first-time users name the deck and confirm its language pair in the same flow. Create it with the first successful save so cancellation leaves no empty deck.

[Import](specs/note-importing/behaviour.md) already supports shared tags, grammar columns and target annotations. Keep its property-by-property precedence. An explicit noun label can coexist with inferred gender. Preserve meaningful text such as *sich* and *qc*. Check proposed additions such as *jmd* against the relevant language pack before stripping or interpreting them. Show a before/after example and let the learner keep literal text.

With import moved, rename Data to Settings if it becomes the home for preferences, backup, restore, purge, build and lexicon information. Flatten the current Settings child to avoid Settings → Settings. Preserve old addresses including `#/data/import` and `#/notes/import`, update the active area and Back destination, and keep storage recovery reachable when the Library cannot open.

## Suggested order

1. **Make outcomes visible.** Standardise the Add, Stats, Library and recovery links. Try the editing header and visible optional fields on a narrow phone and tablet. Check keyboard focus, enlarged text, failed saves and leaving a dirty draft.
2. **Move import and unify the chooser.** Update navigation, deck, import and editing specs first. Walk through first capture offline, cancelled import, ambiguous words, link-only edits and return to the same review position.
3. **Decide the data rules separately.** Settle the mixed-objective case and how long a deliberate unlink lasts. Cover automatic linking and missing directions in the governing specs before implementation. Test with a synthetic older backup, a declined match, a removed lexeme and a suspended card. Compare card identities, schedules and review history before and after restore.

The first step can stand on its own. I would judge it by whether each learner can predict what the next tap will do, where Cancel will take them and which changes have already been saved.
