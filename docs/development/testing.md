# Testing

## Choose the scope

Start with the affected journeys and exception paths. Run the smallest meaningful set of tests first. Expand coverage when shared code, persisted data or related journeys could regress.

- Test domain rules independently of the UI. Include boundary cases and failures for scheduling, persistence, import and export. Check what must remain unchanged after a failure.
- For a bug fix, reproduce the failure with a regression test and confirm it passes after the fix.
- Check affected UI journeys on desktop and mobile, including keyboard use and focus after interactions. Include capture and review whenever a shared change could affect them.

## Check that a test can detect the fault

For each affected journey, identify a plausible mistake and the assertion that would catch it. Trace the test through the actual entry point, dependencies and branch conditions. A service test can prove that a stale save is rejected. A page test must also show the retained draft, recovery controls, focus and successful retry.

Choose fixtures where the correct and incorrect results differ. Hide a leading row before testing deletion from a filtered list. When an editor relies on an optional service, provide it in every affected context, including Study. Check the next action, such as revealing a sibling after moving a note, and verify that unrelated state remains intact.

For a regression, run the failing example before the fix and repeat it afterwards. For new behaviour, identify how a missing or incorrect implementation would fail the test. Where uncertain, try the faulty variant in an isolated copy. Preserve local work. Record what actually failed and distinguish this from reasoning about a test.

## Conditional checks

Choose rows by the behaviour affected, including indirect consumers. Use the [review log](review-comments.md) for concrete regression examples.

| Area | Evidence to collect |
| --- | --- |
| Language packs and grammar | Check representative published entries alongside synthetic examples. Select the exact grammatical features and compare prompts and all accepted answers. Include ambiguous, missing and already transformed inputs. |
| Import, export and restore | Round-trip representative data. Repeat the operation, combine record types and leave individual categories empty. Compare preview counts, confirmation, stored results and visible state. Simulate a changed destination and a failed write. |
| Scheduling and dates | Run date-sensitive tests locally and in UTC, for example `TZ=UTC npm test -- tests/stats.test.ts`. If local time is UTC, also run with `TZ=Europe/Berlin`. Include times on either side of local midnight within one UTC date. Check clock or zone changes and independently scheduled siblings where relevant. |
| Filters and lists | Hide earlier rows, change membership during an operation and remove the final match. Check the next visible focus target and empty state. |
| Shared editors | Exercise routed and embedded entry points with realistic services offline. Check overrides, hidden actions, save, cancel, retry and return to the original context with focus and schedule intact. |
| Data transformations | Reorder, duplicate and overlap records. Combine complete and partial data, conflicts and exclusions. Repeat merge or compact and expand steps. Check exact alternatives, required ordering and warnings even when output is unchanged. |
| Documentation and skills | Resolve changed relative links and heading anchors from the referring file. Check renamed paths, glossary usage, spec status and traceability. Exercise affected workflow decisions with representative inputs. |

## Build representative data

Use [shared factories](../../tests/fixtures.ts) for domain objects and common event sequences. Override only values relevant to the scenario, such as `makeReview({ grade: 'again' })`. Write records explicitly when testing exact shapes, serialisation or malformed input. Keep expected results independent of the factory under test.

Use fixed times and IDs for reproducible event sequences. Keep tests independent of network access where practical. Use synthetic data.

## IDE inspections

Before each commit, inspect the source files it changes, including tests, scripts and new files. Use one call for all of them. There is no need to repeat this for the whole branch before pushing.

In JetBrains, run `lint_files --files ["<project-relative-path>","<project-relative-path>"]` through the IDE tool. Do not call `get_file_problems` for each file, because each call can need its own approval. Files without problems are left out of the result. A path that does not exist fails the whole call, so leave out deleted files.

Fix errors, and warnings that show a real fault in the change. Ignore weak warnings, style suggestions and findings that were already there.

If inspections are unavailable or incomplete, list the uninspected files and reason as a skipped check. Never claim a clean IDE result from compiler or lint output.

## Run checks

See [setup and commands](../../README.md#development) and [package scripts](../../package.json). For example, run `npm test -- tests/indexeddb.test.ts` for IndexedDB changes. Broader checks include `npm test`, `npm run lint` and `npm run build` (type checking and production build).

For browser layout regressions, install Chromium with `npx playwright install chromium` and run `npm run test:browser`.

For individual commits, run focused checks and expand them where the change warrants it. Before pushing UI changes, run `npm run build` followed by `npm run preview`. Open the printed URL at `/eidetic-pedantry/` and exercise the changed behaviour in the built PWA. Share the URL and leave the preview running for manual testing.
