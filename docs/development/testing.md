# Testing

## Choose the scope

Start with the affected journeys and exception paths. Run the smallest meaningful set of tests first. Expand coverage when shared code, persisted data or related journeys could regress.

- Test domain rules independently of the UI. Include boundary cases and failures for scheduling, persistence, import and export. Check what must remain unchanged after a failure.
- For a bug fix, reproduce the failure with a regression test and confirm it passes after the fix.
- Check affected UI journeys on desktop and mobile, including keyboard use and focus after interactions. Include capture and review whenever a shared change could affect them.

## Build representative data

Use [shared factories](../../tests/fixtures.ts) for domain objects and common event sequences. Override only values relevant to the scenario, such as `makeReview({ grade: 'again' })`. Write records explicitly when testing exact shapes, serialisation or malformed input. Keep expected results independent of the factory under test.

Use fixed times and IDs for reproducible event sequences. Keep tests independent of network access where practical. Use synthetic data.

## Run checks

See [setup and commands](../../README.md#development) and [package scripts](../../package.json). For example, run `npm test -- tests/indexeddb.test.ts` for IndexedDB changes. Broader checks include `npm test`, `npm run lint` and `npm run build` (type checking and production build).

Before committing UI changes, run `npm run build` followed by `npm run preview`. Open the printed URL at `/eidetic-pedantry/` and exercise the changed behaviour in the built PWA. Share the URL and leave the preview running for manual testing.
