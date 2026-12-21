---
update: #23
base: 5e1f5b8cef3f5b7bc75a3be58d77538775b4e4b0b575720aee11093173ddfe7c
title: Lexicon update script and French lexicon
labels: foundation
phase: 1
depends-on: #6
---

The maintainer runs one command to create or update a language's lexicon from Wiktionary data, then publishes it with the app as small static files. This covers journeys J1 and J2 and exception paths E1–E5 of the [linking spec](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/behaviour.md), increment 1 of its [implementation](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/implementation.md).

## Behaviour

- `npm run lexicon:update -- fr` downloads the English-Wiktionary extract (about 2.9 GB) from kaikki.org into `data-src/`, which git ignores. It resumes an interrupted download and skips one already done for the same source date.
- It streams the file and keeps French single-word nouns, verbs and adjectives that are headwords, with lemma, part of speech, gender, inflected forms and tags. It drops meanings, pronunciation, etymology, phrases, proper nouns and inflected-form entries.
- It writes `public/lexicon/fr/manifest.json` and one JSON file per two-letter start of the lemma, under a folder named for the lexicon version (the source date). Any file over 300 kB is split by a third letter. Lexeme IDs such as `fr:livre:noun:f` depend only on language, lemma, part of speech and gender.
- It shows a summary of counts and sizes. It runs a coverage check on every `data/fr-*/*.csv` (found, several matches, not a word, not found, disagreement, by row). On an update it shows lexemes added, removed and changed, and deletes the previous version's folder.
- A failed download, an unreadable file, more than 1% bad lines or an unknown language stops the script with `public/lexicon/` unchanged.

## Acceptance criteria

- [ ] On a committed fixture extract, only French single-word nouns, verbs and adjectives are published, with the expected IDs, genders and forms. Two runs give byte-identical output.
- [ ] The coverage report classifies every row of `data/fr-de/a-plus-2-unite-2.csv`.
- [ ] An update that adds, removes and changes one lexeme reports exactly those.
- [ ] Each failure case leaves `public/lexicon/` unchanged.
- [ ] The first real French lexicon is committed, with its summary and sizes recorded in the implementation spec.
- [ ] Lexicon JSON is not precached by the service worker.

## Out of scope

- Fetching or using the lexicon in the app (FD-24), linking (UC-14), German and other languages, and running the update in CI.
