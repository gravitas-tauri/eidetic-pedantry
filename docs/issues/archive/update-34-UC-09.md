---
update: #34
base: b6935ce7807a07e5a4f36e46e1a71cb56caa55bc8edcc0dfabbdf357b70da575
title: Create, rename and delete decks
labels: organize, usecase
phase: 1
depends-on: #11, FD-23
---

Manage decks. A deck that notes belong to has a target language and a base language (#97). Until this exists, every card sits in the built-in default deck, which can't be deleted. The default deck's base language is English.

## Open questions

- **Kinds of deck.** #97 distinguishes source decks, which notes belong to and which have a target and base language, from combined, derived or filtered decks, which can include notes or cards from source decks with different languages. Does this issue manage both kinds, or only source decks?

