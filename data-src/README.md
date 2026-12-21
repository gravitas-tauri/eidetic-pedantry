# Lexicon sources

Raw data for the [lexicon](../docs/specs/linking-notes-to-lexemes/behaviour.md). Nothing here except this file is committed or shipped.

## Updating a lexicon

```sh
npm run lexicon:update -- fr
```

Needs Node 22.18 or later, which runs TypeScript directly. The script:

1. Reads the current dump date from [kaikki.org raw data](https://kaikki.org/dictionary/rawdata.html). The dump date becomes the lexicon version.
2. Downloads `raw-wiktextract-data.jsonl.gz` (about 3 GB) here as `raw-wiktextract-data-<date>.jsonl.gz`. An interrupted download is kept as `.part` and resumed by running the command again. A completed download for the same date is reused.
3. Writes `public/lexicon/<language>/`, then prints a summary, the changes since the published version, and coverage of the sample notes in `data/<language>-*/`.

To rebuild from a file you already have:

```sh
npm run lexicon:update -- fr --file data-src/raw-wiktextract-data-2026-10-01.jsonl.gz --version 2026-10-01
```

Review the summary and coverage report, then commit `public/lexicon/<language>/`. Delete old downloads by hand.

## Source and licence

- **Data:** the English-Wiktionary extract made by [Wiktextract](https://github.com/tatuylonen/wiktextract) and published by [kaikki.org](https://kaikki.org/dictionary/rawdata.html). It covers every language, described the same way with English tags. The per-language files on kaikki.org are deprecated, so they are not used.
- **Licence:** Wiktionary content is available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The lexicon is derived from it and keeps the same licence. Each `manifest.json` records the source and licence.
- **Citation requested by kaikki.org:** Tatu Ylonen, "Wiktextract: Wiktionary as Machine-Readable Structured Data", LREC 2022.
