# IDLE screen studies

Open [index.html](index.html) directly in a browser. No server, install or build is needed. Use the screen picker to jump between views. At desktop widths the viewport picker changes the preview width. On a phone the preview fills the window.

Edit [examples.js](examples.js) for sample words and forms, [objectives.js](objectives.js) for session selection and [screens.js](screens.js) for the other screens. Edit [style.css](style.css) for appearance. Refresh to see changes and reset the examples. The preview reads the existing app colour and type tokens. All state lives in memory.

- Open Edit note. Choose *la tour* or *le tour* directly. Open *gare* for an imported hint or *train* for a conflict. Save and inspect Library.
- Open Review grammar to resolve a conflict or inspect a removed word.
- On Decks, choose + New deck. Enter a name, description and language pair. On the deck page, Rename deck also edits the description. Try deleting an empty deck, then compare with a populated deck.
- Try + Add notes from Library or any deck. Choose Add a note or Import notes. From a deck, both forms preselect that deck. Import the sample file. Compare *rue* with *tour*.
- Open Study. Repeat previous starts immediately. Selecting a deck or saved filter also starts it immediately.
- In New learning objective, choose decks, tags and questions. Try recognition alone, then include production. The missing production card is created only when you start a matching session with production.
- Search for French on the move in Decks. Pick Conjugation to compare Present with unavailable Passé composé. Reset and choose Berlin and Travel under Tags for German noun cases, verb tenses and adjective agreement. Preview questions before starting.
- Choose Nouns to practise only identified nouns. Open Grammar needs review to see why *tour* and *train* are missing. Choose *la tour* in Edit note and save, then check Nouns again.
- Tick Save as filter and name the selection. End the session and find it under Select a saved filter. Repeat previous and saved filters reset on reload.
- Open Study → Select a saved filter → French gender practice. Both cards ask for `___ tour`. Use *tower* and *turn* to choose the article. Tap either face to flip. Flipping never grades the card.
- Open Study → Select a saved filter → German at home · noun practice. The first four questions demonstrate recognition, production, gender and plural for *das Haus*. Try Edit note → Clear choice → Save on the first card. Both vocabulary directions remain and the two grammar questions for that note are skipped. See the [format table](../../idle-design-musings.md#prompt-and-answer-formats).
- Tap the prompt to reveal the answer. Try editing before or after reveal. Bury and Suspend skip a single card without grading it. Bury lasts until local midnight and Suspend lasts until the mockup resets. Reload to restore all sample cards.

This is a design sketch. The eight decks use sample French and German nouns, verbs and adjectives. The preview and sessions use representative forms, including one subject per tense and masculine singular German adjective examples. Counts describe the sample questions only. File operations, settings beyond theme, scheduling, persistence, history and navigation guards are simulated or omitted. The screen picker can bypass normal journeys.

- In New learning objective, filter by the **Noun examples** tag. Compare recognition for *Lehrer*, *die Lehrer* and *die Häuser*. Gender uses the singular for all three. Plural pairs *der Lehrer* with *die Lehrer*.
- Preview Declension for *die Eltern*. Only accusative, dative and genitive plural appear. This noun has no Gender or Plural card.
- Reveal Gender for *école*. The answer shows *l’école* and *Féminin* because the article conceals gender.
