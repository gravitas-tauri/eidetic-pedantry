# Demo data: implementation

Status: current. [Behaviour](behaviour.md).

## Boundaries

Synthetic fixtures and development bootstrap are separate from production data. Existing storage and scheduling rules validate the event log.

## Design

The development app uses the `eidetic-pedantry-demo` database and `study.filters.demo.v1` repeat key, seeds the sample on launch, and discards it on a later launch. Other development windows share this database and are invalidated when it is reset. `VITE_DEMO_DATA=0` opts out for browser tests and work requiring ordinary storage. Screenshot tooling uses the same sample with an isolated browser context. Production builds retain their ordinary storage and exclude the sample bootstrap.

`src/demo/data.ts` constructs an event log, saved word forms and study selections relative to the current time. `src/demo/seed.ts` loads them through the app's storage and filter interfaces. The German verbs fixture supplies a [**deck**](../../glossary.md#deck) description and the Verbs [**saved filter**](../../glossary.md#saved-filter) sets `wordTypes` to `verb`. Existing practice selection rules restrict a mixed-objective filter to the word classes of its grammar objectives.

## Cost and limits

Demo changes do not survive a fresh launch. Grammar examples are limited to forms supported by the language packs.

## Documents to update

Keep the development and screenshot instructions aligned with demo loading and its isolation guarantees.

## Verification

Test **deck** and note counts, independent review histories and filter selections, reset behaviour, isolation from ordinary storage and production exclusion. Run the screenshot generator and relevant browser tests.