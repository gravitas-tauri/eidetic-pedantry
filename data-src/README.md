# Lexicon sources

Raw data for the [lexicon](../docs/specs/publishing-lexicons/behaviour.md). Nothing here except this file is committed or shipped.

## Extracting one language for local checks

```sh
npm run filter-wikextract -- --language fr
```

The command streams the newest dated local `raw-wiktextract-data-*.jsonl.gz` dump.
It keeps complete records in source order where the top-level `lang_code` matches.
For the October 2026 dump it writes `data-src/fr-wikextract-data-2026-10-01.jsonl.gz`.
A successful run replaces the matching extract. The original dump stays intact.

Use the smaller file for repeated searches or as the updater’s `--file` input
with the same source date. Filtering does not publish a lexicon.

## Updating a lexicon

```sh
npm run lexicon:update -- fr
```

Needs Node 22.18 or later, which runs TypeScript directly. The script:

1. Reads the current dump date from [kaikki.org raw data](https://kaikki.org/dictionary/rawdata.html). The dump date identifies the source download.
2. Reuses `<language>-wikextract-data-<date>.jsonl.gz` here when available, including extracts made by `filter-wikextract`. Otherwise it saves the matching records during the first successful read of the raw dump. An explicit `--file` bypasses this cache. To rebuild a corrupt extract, move it aside and rerun the command.
3. When a raw dump is needed, downloads `raw-wiktextract-data.jsonl.gz` (about 3 GB) here as `raw-wiktextract-data-<date>.jsonl.gz`. An interrupted download is kept as `.part` and resumed by running the command again. A completed download for the same date is reused.
4. Compares a SHA-256 hash of the generated files and indexes with the previous publication. Identical output keeps the published version and source credit, even for a newer dump. A date-only publication gets a fresh version once so clients fetch corrected files.
5. Publishes changed data under a strictly increasing UTC timestamp with colons omitted from the folder name. The manifest keeps the full timestamp, source date and content hash. The script prints a summary, the changes since the published version, and coverage of the sample notes in `data/<language>-*/`.

To rebuild from a file you already have:

```sh
npm run lexicon:update -- fr --file data-src/raw-wiktextract-data-2026-10-01.jsonl.gz --version 2026-10-01
```

Use the dump date for `--version`. Never change it to force a refresh. Deploy the manifest and its directory together.

Review the summary and coverage report, then commit `public/lexicon/<language>/`. Delete old downloads by hand.

## Source and licence

- **Data:** the English-Wiktionary extract made by [Wiktextract](https://github.com/tatuylonen/wiktextract) and published by [kaikki.org](https://kaikki.org/dictionary/rawdata.html). It covers every language, described the same way with English tags. The per-language files on kaikki.org are deprecated, so they are not used.
- **Licence:** Wiktionary content is available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The lexicon is derived from it and keeps the same licence. Each `manifest.json` records the source and licence.
- **Citation requested by kaikki.org:** Tatu Ylonen, "Wiktextract: Wiktionary as Machine-Readable Structured Data", LREC 2022.
