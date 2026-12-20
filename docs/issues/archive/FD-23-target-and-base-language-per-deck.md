---
id: FD-23
title: Target and base language per deck
labels: data, foundation
phase: 1
---

Each deck pairs a **target language** (the language being learned) with a **base language** (one the learner already knows), so a German deck can be learned from French as well as from English. A note's meaning is in its deck's base language, and card types ask between those two languages instead of to and from English.

The [rough spec](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/Language%20Flashcard%20App%20Rough%20Spec.md) assumes English is the base language: a note has "target text, English", card types are "Target → English", and a deck has one language. Today every note is stored with `front` (target language), `back` (meaning) and its own language code, and every deck has one language code.

Related: decks #34, per-deck options #37, card types #38, language packs #24, generated cards #41 and the Library in #96. Settle this before #34 lets people create decks.

## Behaviour

- A deck has a target language and a base language, and they differ. Both are chosen when the deck is created.
- A note's front is in its deck's target language and its back is in the base language. Recognition asks target → base, and production asks base → target. Where the interface names the languages, it uses the deck's pair, such as "German → French".
- Grammar such as genders, articles and inflected forms comes only from the target language's pack. The base language may need a pack to extrapolate forms (eg. verb tenses) to display on cards.
- Assume existing notes will be purged so no need for backwards compatibility.
- Interface text never assumes English.

## Acceptance criteria

- [ ] A deck stores a target and a base language, and they cannot be the same.
- [ ] A German–French deck asks German → French for recognition and French → German for production.

## Out of scope

- Linking notes across languages, such as Lehrer ↔ professeur ↔ teacher.
- Decks that are not about a language, such as physics facts.
- Translating the app's interface.
- Generating inflected forms (#24, #41).
- Importing or re-reading existing notes.

## Glossary

- New: **Target language**, the language a deck teaches. **Base language**, the language a deck's meanings and prompts are in.
- Changed: **Deck** has a target and a base language instead of one language. **Card type** definitions say "base language" instead of "English" (for example, Recognition is target to base language).

## Open questions

1. **Note language vs deck language.** Notes store their own language code today. *Approach:* a note belong's to a deck with a target and base language.  A note or cards from that note may be selected for use in other decks.  Need to differentiate between "source/note/authorativie" decks which have a taget and base language, and "combined/derived/filtered" decks which can include notes/cards from other decks whcih may not all have hte same base/target language. 
2. **Cards in another deck.** #41 lets generated cards go into a different deck from their note, but the glossary says a deck groups notes. Which deck's languages apply? *Proposed:* See previous. Revisit #41's "put in deck" choice in favour of tags or filtered sessions (#53).
3. **Changing a deck's languages.** *Proposed:* the target or base language cannot change once the deck has notes. 
4. **Field names.**   `front` and `back` belong to cards only.  Notes should use `target` and `base` or `phrase` and `meaning` or some other form
