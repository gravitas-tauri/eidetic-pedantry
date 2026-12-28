# Adding a language pack

A [deck language](../specs/managing-decks/behaviour.md#deck-languages) can be available without a lexicon. Add a pack to supply grammar fields and rules for [lexeme lookup](../specs/linking-notes-to-lexemes/implementation.md).

Keep language-specific rules in the pack so another language can be added without rewriting the core. Treat AI-generated grammar as suggestions requiring independent verification.

1. Implement [LanguagePack](../../src/core/grammar/LanguagePack.ts) in `src/core/grammar/<code>/index.ts`. The [French pack](../../src/core/grammar/fr/index.ts) shows how the public entry point delegates to local files. Keep language-specific spellings, feature keys and drill generators inside that directory.
2. Register the pack in [the registry](../../src/core/grammar/index.ts). Add the language code to the deck language list only if missing.
3. Build the language’s lexicon with `npm run lexicon:update -- <code>`. Keep generated, versioned reference files separate from saved lexemes and user decisions.
4. Check extraction, matching, sample coverage, backup and app-file round trips. Extend the shared grammar types and lexeme validation for genuinely new features such as grammatical case or neuter gender.

The editor renders the registered fields. Capture, import, editing and background checking use the same rules.

Implement `inflectedForms` in the pack directory. Return ordered [inflected forms and drill questions](../specs/generating-inflected-forms/behaviour.md) using stable feature keys. Include supported slots with missing evidence as unavailable. The shared [generateInflectedForms](../../src/core/grammar/index.ts) checks the link and identifies unsupported requests.
