# Viewing inflected forms — implementation

Status: current. [Behaviour](behaviour.md).

## Boundaries and design

The existing Edit [**note**](../../glossary.md#note) [**lexeme link**](../../glossary.md#lexeme-link) section owns the toggle and view. It loads the active link and [**saved lexeme**](../../glossary.md#saved-lexeme) through the existing linking service and calls `generateInflectedForms` with the target language and snapshot. It never uses note text as a lookup key, renders a read-only table without selection state, leaves creation to [Study](../study-session/implementation.md#grammar-practice), and ignores results after unmount. Closing or changing the link discards the view. The generator owns forms, alternatives, supported selections and gaps; no grammar rules are duplicated.

For R1–R2, a presentation mapping in the lexicon module places generator results by kind and [**feature key**](../../glossary.md#feature-key) into the language- and [**part of speech**](../../glossary.md#part-of-speech)-specific layouts. Preserve distinct selections even when their answers match; show every returned alternative, with German verb subjects in row headings rather than answers. Mark the German noun lemma after the word and explain the marker visibly and accessibly as a starting form; distinguish an unavailable noun form from an available [**article**](../../glossary.md#article), and do not treat an absent selection as a generated gap. Omit unsupported groups and label unoffered positions distinctly from returned reasons.

Loading and retry use the existing link section. Render captions and semantic row and column headers, associate each cell with its headers, and expose the toggle's expanded state. Style unavailable reasons with a subdued text treatment meeting 4.5:1 contrast in each theme; retain the reason text. A removed saved copy is passed through unchanged. No storage schema, route, network dependency or migration is introduced.

## Cost and limits

The existing linking read loads the library and saved copies; mapping results is linear in the generated selections, with bounded layout positions for the supported groups. Generator coverage and the published-data quality limitation are described in [generation](../generating-inflected-forms/implementation.md#cost-and-limits).

## Verification

Cover R1–R3 and the behaviour examples with synthetic saved data: verify each German and French layout, feature-to-cell placement, alternatives, subjects, independent **article** and noun results, unoffered positions and missing reasons. Exercise removal, missing copies and read failures offline; assert no network or data writes. Check table semantics, contrast in each theme, keyboard, focus and narrow-screen layout in the built PWA. Run targeted tests, lint and the production build.