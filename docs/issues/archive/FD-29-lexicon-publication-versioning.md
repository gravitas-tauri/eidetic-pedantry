---
id: FD-29
title: Version lexicon publications independently of source dumps
labels: foundation, data
---

A learner should receive corrected inflected forms even when the maintainer rebuilds from the same Wiktionary dump. Rebuilding identical content should leave the published files and offline caches alone.

The reflexive extraction work in #24 changed 1,032 German and 92 French lexemes from the same 2026-10-01 dump. The manifest file sizes changed but the version and file URLs stayed the same. Even **Check now** skips saved lexemes at that version, and the service worker can return older files from its cache.

This extends the builder in #23 and device refresh in #100. Preserve saved lexeme backup and restore from #101 and the compatibility guarantees in #124. The extraction corrections in #120 and #137 are separate work.

## Relevant specs

- [Linking notes to lexemes](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/behaviour.md) and [implementation](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/linking-notes-to-lexemes/implementation.md) — J1, J2, J6, J7, E14 and E15 cover publication, refresh, removal, retry and restore.
- [JSON backup format](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/file-formats/implementation.md#json-backup), [backup](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/backup-data/behaviour.md) and [restore](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/restore-backup/behaviour.md) govern saved copies and their versions.

## Behaviour

### Compare the completed build before publishing

Build each language independently in temporary storage. Keep the source dump date for download reuse, attribution and the existing local-file option. Give the manifest three distinct fields.

| Field | Meaning |
| --- | --- |
| `sourceDate` | Date of the Wiktionary dump used for this publication, such as `2026-10-01`. |
| `version` | Ordered publication identifier. Use a UTC timestamp with fixed precision, such as `2026-12-23T09:15:30.000Z`. |
| `contentHash` | SHA-256 digest of the deterministic output used by the builder to detect changes. |

Compare the candidate hash with the last publication **after** extraction, filtering, merging, partitioning and indexing, **before** assigning a new version or replacing any published files. Include ordered relative file names and bytes with unambiguous boundaries, split information and plural lookup indexes. Exclude the version directory, timestamps, source metadata and the hash itself. File sizes or lexeme counts alone cannot detect a same-length spelling correction.

- On the first publication, or when content differs, allocate a strictly newer version. Use a filesystem-safe encoding of it in immutable data URLs. Handle repeated timestamps and a clock moving backwards without overwriting an existing version or publishing an older one.
- When content matches, report no changes and leave the manifest, attribution, version and data files untouched, even if the build time or source date differs.
- For the first transition from a date-only manifest, publish once under a fresh version and URL even if the existing files match. A device may have cached different bytes under that same date. Subsequent builds use normal content comparison.
- Validate the complete candidate before the existing atomic swap. A failed build or comparison must leave the previous publication usable.

### Refresh existing devices safely

Read the language manifest on the usual online startup check and **Check now**. Use the publication version for ordering, refresh, saved lexemes, candidate checks and cache identity. Keep content comparison in the builder. A device need not fetch every data file to decide whether to refresh.

Accept legacy date-only manifests, file paths, stored records and backups alongside the new format. Use consistent version comparisons across refresh, storage, cache eviction and restore. Update service worker URL matching and remove assumptions about ten-character directory names. Preserve offline availability, stale-write protection and retry after partial refresh. Show the publication version and distinguish the source date wherever both are displayed.

## Acceptance criteria

- [ ] Rebuild identical input twice. The second run reports no changes and leaves all published bytes and paths untouched. A different dump date with identical output also leaves the publication unchanged.
- [ ] Change extraction on the same dump, including a same-byte-length correction. Only the affected language gets a new version, hash and data URLs. A lookup-index-only change also triggers publication.
- [ ] Two changed builds on the same day produce ordered, distinct versions. Test equal and backwards clock readings. A failed build leaves the last good publication intact.
- [ ] Start with a date-only manifest and a device holding older bytes under that date. Demonstrate the one-time transition, then a no-op rebuild. Verify startup and manual checks fetch corrected data despite a populated cache.
- [ ] Refresh saved lexemes and candidate checks without changing notes, links, cards or review history. Test offline use, interrupted refresh, retry and stale responses. An unchanged version skips already-current records.
- [ ] Restore an existing date-only backup offline, refresh online and round-trip a backup containing both version formats. Reject malformed versions. Preserve newer local copies and existing backup compatibility rules.
- [ ] Cover the builder and client with deterministic fixtures and a controlled clock. Verify cache behaviour in the built PWA. Update the governing specs, [glossary](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/glossary.md) and [maintainer instructions](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/data-src/README.md).

## Terminology

- **Source date** — the date of the upstream Wiktionary dump.
- **Lexicon version** — the ordered identifier of a language's publication, independent of the source date.
- **Content hash** — the builder's fingerprint of the published data and lookup indexes.

## Out of scope

Changes to grammar rules, source filtering, grading, check frequency or hosting. Keep generated lexicon updates separate from the implementation changes.
