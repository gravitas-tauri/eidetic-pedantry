---
update: #106
base: 1a8f8815e5c8e1e95178b04d2f99e23be51fc5dba8bc4139744e219bd51dabf5
title: BUG-03: Accept base/target or language headers in simple note imports
labels: bug, capture
phase:
depends-on:
---

People can import notes using headers that identify the target text and meaning by role or language. This changes the Simple layout from #30 and #19 and uses the deck languages from #97.

The Simple layout in [Import notes](https://github.com/gravitas-tauri/eidetic-pedantry/blob/main/docs/specs/note-importing/behaviour.md) requires `front` and `back`. These describe card faces and leave the language direction unclear. A file labelled by note language or role fails header recognition.

## Behaviour

With German as the base language and French as the target language, open Data → Import notes and choose either CSV below.

```csv
base,target
das Buch,le livre
```

```csv
fr,de
le livre,das Buch
```

Both should preview the same note with target text “le livre” and meaning “das Buch”.

## Acceptance criteria

- [ ] Simple imports accept `base` (meaning) and `target` (target text) in either order. Replace `front` and `back`. For old headers, explain how to rename them (`front` → `target`, `back` → `base`).
- [ ] Alternatively, accept language identifiers such as `fr` and `de` as column headers. For a deck with languages set, map columns by language regardless of order. Reject a mismatch before import, show the expected and supplied languages, and leave the deck and notes unchanged.
- [ ] For a new deck, use the two language headers to set the deck languages. Show the target and base languages in preview before saving. Cancelling leaves the deck uncreated.
- [ ] Reject missing, duplicate or ambiguous language columns with actionable feedback. Preserve optional context and source columns and existing delimiter support.
- [ ] Update the Simple layout spec, examples, validation messages and tests. Preserve the versioned app export layout.

## Out of scope

- Changing the versioned app export layout, backup format or the languages of an existing deck.

## Open questions

- Should full language names be accepted alongside codes such as `fr` and `de`?
- For a new deck, should the person choose the target language in preview or should column order set the direction?

---
**ID:** BUG-03

