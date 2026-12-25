---
id: BUG-09
title: Prevent filtered language extracts from blocking automatic lexicon builds
labels: bug, data
---

Greptile reported this regression in PR #156 for #137. The standalone filter can replace a usable cache with an extract that the next automatic build rejects, even when the raw dump is usable.

## Relevant specs

- [Publishing lexicons — cache reuse and unreadable lines](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/publishing-lexicons/behaviour.md)
- [Publishing lexicons — validating the language subset](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/publishing-lexicons/implementation.md)

## Reproduction

1. Prepare a dated raw Wiktextract dump with one valid French noun, one `{"lang_code":"fr"}` record and 98 valid German records. Exactly 1% of the dump is unreadable.
2. Run `npm run filter-wikextract -- --language fr`. Both French records pass the language check and the command saves them.
3. Run an automatic French `lexicon:update` for the same source date. It prefers the cache and stops with `Too many unreadable lines` because 50% of the extract is unreadable.

## Behaviour

Apply the updater’s record classification and subset limit before replacing the cache. Report why an over-limit extract was skipped. Preserve the raw dump and any previously usable cache. Keep matching records in source order for accepted extracts.

## Acceptance criteria

- [ ] Add a regression test that runs the standalone command and then the automatic updater against the same temporary data directory and source date. With the reproduction above and no prior cache, the command leaves no cache or partial file and the updater succeeds from the raw dump.
- [ ] Repeat with a valid cache already present. Its bytes remain unchanged, no partial file remains and the updater successfully reuses it.
- [ ] With 99 valid French records and one unreadable French record, the command saves all 100 records and the updater accepts the cache at exactly 1%.

## Out of scope

Changing the unreadable-line threshold or automatic cache selection order.
