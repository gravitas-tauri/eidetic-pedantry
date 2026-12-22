# Coding conventions

## Components and names

Use Vue 3 idioms and prefer TypeScript for new application code. Keep components and functions small and focused. Follow the [layer boundaries](layer-boundaries.md) when deciding where logic belongs.

Use PascalCase for Vue components, camelCase for TypeScript functions and the `useXxx` convention for composables. Follow the [glossary](../glossary.md) across code, screens and specs. Use one term for each concept and one meaning for each term.

## Failures in the interface

Handle expected outcomes such as edit conflicts separately. Explain what happened, whether anything was saved and what the person can do next. Preserve their input when they can retry.

For unexpected UI failures, call [reportError](../../src/shared/reportError.ts) with a short operation name and the caught error. Show appropriate feedback as well. Keep personal data, file contents and credentials out of diagnostics.

When deliberately throwing an exception caught in the same scope, place `// noinspection ExceptionCaughtLocallyJS` immediately before the throw. See the startup checks in [providers](../../src/app/providers.ts).

Use the [coding checklist](coding-checklist.md) to review accessibility, loading, empty, offline and error states.
