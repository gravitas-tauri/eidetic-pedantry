# Linking notes to lexemes

Status: planned. [Implementation](implementation.md).

## Purpose

I can practise [**gender**](../../glossary.md#gender), plurals and [**conjugation**](../../glossary.md#conjugation) without typing in the forms. Linking a [**note**](../../glossary.md#note) to a [**lexeme**](../../glossary.md#lexeme) gives the app the word's [**part of speech**](../../glossary.md#part-of-speech), **gender** and [**inflected forms**](../../glossary.md#inflected-form). The data comes from a [**lexicon**](../../glossary.md#lexicon) [published with the app](../publishing-lexicons/behaviour.md) for the [**target language**](../../glossary.md#target-language).

## Choose a word

The [deck’s target language](../managing-decks/behaviour.md#deck-languages) determines the dictionary and language pack for articles, gender and inflected forms. Reversing a vocabulary question leaves that choice unchanged.

- In Add note or Edit note I see imported hints and dictionary matches under Grammar. One compatible match links automatically on save. A manual choice or explicit clearing takes precedence. A cleared choice stays clear until I choose again or change the lookup text or hints.
- For *tour* I can choose *la tour* or *le tour* by meaning. If a hint contradicts the only match, I see why and can still choose it.
- I can change the entry or keep the current word. I see [Clear choice](../../idle-design-musings.md#forms-and-page-layout) only while an entry is selected. Save commits the decision. Cancel discards it, including [during study](../study-session/behaviour.md#correct-a-note).
- Changing lookup text clears pending suggestions. After 400 ms without changes the editor checks supported single words online. Late results cannot replace a newer choice.
- With no match, no supported dictionary or no connection I can still save. Saved entries and completed choices work offline. If the note saves but linking fails, I see what succeeded and can retry the link.

## Review grammar

- In Library I open **Review grammar**. I see the words needing attention, their meanings and the reasons, or “All caught up”.
- I can resolve multiple matches, conflicting hints and removed entries directly in the list using the same choices as in the editor. A confirmed override settles the conflict.
- Choosing here saves immediately, updates the count and moves focus to the next unresolved word. Undo restores the previous decision. Leaving a word undecided keeps it for later.
- I can reopen a cleared or previously declined choice in Edit note. A decision records an event and keeps the note text, cards and schedules intact.
- A failed write keeps my choice for retry. If another window changed the note or link I see its current state without overwriting it.
- Unchecked notes are counted separately. Online checks can add results without taking focus or changing an active choice. A failed check offers retry. A single compatible match found later links automatically unless I already made a decision.
- [Study](../../idle-design-musings.md#session-cards) uses the same reasons on the answer side. Ordinary vocabulary practice remains available.

## Import a file

- In the [preview](../note-importing/behaviour.md#import-preview) I see automatic matches and words that need a choice. For example, a feminine noun hint resolves *livre*, *tour* has two matches, an unknown word has none and a phrase is skipped.
- On confirmation the batch saves one link, its dictionary copy and all completed checks with the four notes. Both *tour* choices remain available offline.
- A failed or cancelled online check discards partial results. I can retry or import using local evidence alone.

## Dictionary updates

- In Settings → Lexicons I see supported target languages, versions, credits and update status. **Check now** checks once even if pressed twice.
- Updates refresh saved entries and recheck unmatched notes. I see how many changed or need attention. Failed checks keep available copies and show retry without inventing a version.
- After [restoring a backup](../restore-backup/behaviour.md) I can use saved entries offline. The next online start refreshes them.

<a id="e14-linked-lexeme-no-longer-in-the-lexicon"></a>

### Missing or removed entries

- If an entry disappears, the saved word stays available. I see the warning and can choose a replacement or clear it.
- If a copy is missing, I see the entry ID and can change or clear the link. A spelling edit that invalidates a match flags the mismatch without silently removing the link.

## Reference

### Import counts

Use the [final import preview](../note-importing/behaviour.md#interpreting-textbook-entries). A blocking error prevents saving. Count each retained **note** once after expansion and duplicate removal. Skip literal alternatives and **phrases**. Use one of these outcomes per eligible **note**.

| Evidence | Outcome |
| --- | --- |
| No candidates | No match, leave unlinked |
| Candidates exist but all contradict explicit hints | “Needs confirmation”, leave unlinked and keep choices offline |
| Exactly one compatible candidate | Automatically **link** when I import the notes |
| Several compatible candidates | Leave unlinked and offer manual selection |

Explicit [**note grammar**](../../glossary.md#note-grammar) records intended usage independently of a **link**. Eliminate only proven contradictions in **part of speech**, **gender**, number or supported verb properties. An unknown property remains compatible. A plural form can belong to a singular **lemma**. Apply the same [number disagreement check](../note-editing/behaviour.md#inherited-grammar) as the editor. For example, *Haus* and *haus* marked plural require confirmation when the only recorded plural is *Häuser*. Both *Häuser* and *hauser* qualify. A verb supporting both reflexive and ordinary senses fits a reflexive hint. Ambiguous **articles** and other inferred hints can rank choices but cannot eliminate alternatives. Only contradictory [explicit grammar](../note-importing/behaviour.md#explicit-and-inferred-grammar) blocks **import** on grammar grounds. In both German and French, use compatible clues to rank candidates and ignore conflicting inferences. A pronoun alone cannot exclude a non-reflexive candidate. A disagreement with the **lexicon** alone never blocks saving an unlinked **note**.

Check a shared-spelling pair once, without inferring a specific **gender** from translation order. Check distinct expanded outputs independently. Keep all original candidates available for manual selection, including excluded ones. The linked **lexeme** alone supplies the paradigm for [grammar exercises](../generating-inflected-forms/behaviour.md). Hints cannot supply missing forms or override a paradigm. Preserve conflict safeguards. [Publication coverage](../publishing-lexicons/behaviour.md#r7--changes-and-coverage) counts source entries independently of **import** transformations.


### Published files

The [publication rules](../publishing-lexicons/behaviour.md) define **lexeme** IDs, forms and file grouping. The app reads the language manifest on online startup and **Check now**. It compares the **lexicon version** with saved copies and candidate checks. The Lexicons list in Settings credits Wiktionary contributors and shows the licence. It lists the [**source date**](../../glossary.md#source-date) separately when available. Date-only publications and offline copies remain usable.

Fetch only the files needed for a **lookup**. Once *oasis* has loaded, a second word in the same file and version reuses the cached copy.

### Cleaning rules

Before matching, the target text is cleaned. The rules for each language are part of that language's data. French:

| Target text | Cleaned | Hints |
| --- | --- | --- |
| `l'oasis (f.)` | oasis | feminine |
| `la livre` | livre | feminine |
| `marocain/marocaine (adj.)` | marocain | adjective |
| `produire qc` | produire | verb |
| `se perdre (dans qc)` | perdre | verb, reflexive |
| `l'artisan (m.) / l'artisane (f.)` with paired German nouns | artisan and artisane separately | masculine and feminine respectively |
| `ne ... pas ... pour autant` | (none) | not a word |

- Leading **articles** are removed: *le*, *la*, *l'*, *les*, *un*, *une*, *des*.
- *se* and *s'* are removed and mark a [**reflexive verb**](../../glossary.md#reflexive-verb).
- For **lookup** only, ignore parenthetical text and apply the [**note** grammar](../note-editing/behaviour.md#note-grammar) before **article** hints.
- *qn*, *qc*, *qn/qc* and *qc/qn* suggest a verb, including in parentheses. Keep a slash inside a placeholder distinct from a slash between headwords. For example, `former (qn/qc)` can look up `former`, while `former/créer qn/qc` stays literal.
- Interpret alternatives according to the [textbook rules](../note-importing/behaviour.md#interpreting-textbook-entries). Never silently select the first spelling of an unresolved expression.
- Anything still containing a space or `...` is not a word and is never looked up. When an edit turns a word into a **phrase**, the next successful check discards its old candidates.
- Match **lemmas** ignoring case and accents. For a plural, also match recorded noun and adjective plurals. Include a **lexeme** once even when both match. Never guess a singular. A linked plural remains a match.
- Rank exact accents on the matching **lemma** or **inflected form** first, ignoring case and equivalent Unicode spellings. Then prefer compatible **part of speech** and **gender**. For a plural, prefer evidence of that plural among otherwise equal candidates. Break ties by **lexeme** ID. Keep every alternative. Ranking cannot turn several candidates into an automatic **link**.

### Backup and restore

- **Backups hold the link events and every saved lexeme.** A **restore** adds **saved lexemes** that this device lacks, or holds in an older version.
- **Purging local data removes saved lexemes and checks too.**

## Decisions

- **Fetch files on demand, not the whole lexicon.** What a person downloads grows with their vocabulary, not the language. Precaching 19 MB (2.2 MB compressed) per language would slow every install.
- **Links are events. Saved lexemes and checks are not.** **Links** record the selected word, including automatic matches. **Lexemes** are published reference data, and checks can be recalculated.
- **Saved lexemes go in backups anyway.** Without them, a **restore** after a **lexicon update** could leave a **link** with no grammar data. The cost is 1–2 kB per linked **note**.

- **The lexicon supplies grammar.** Meanings come from **notes**.
- **Compare publication versions.** Nobody edits **lexemes** on a device. The version is only how a device knows its saved copies are older than the published **lexicon**.

## Acceptance examples

- A device holds a date-only copy when the first timestamped publication arrives. Refresh and **restore** keep the newest saved copy, even with cached older files.
- A feminine hint resolves *l’oasis* automatically when there is one compatible match. Save records the link and dictionary copy.
- Choose *la tour* in Review grammar. The count falls by one. Undo restores both choices.
- Change or clear a choice and cancel. The saved word remains. Save the same edit and verify one decision.
- The four entries yield one link. Failure leaves no partial batch.
- A saved entry still works. Unchecked words wait for a connection.
- The old copy remains usable until I choose a replacement or clear it.
- A late result preserves my active choice. A stale write preserves the other window’s decision.
- A refresh that fails part-way keeps old versions where not refreshed and finishes at the next online start. Retrying through **Check now** or reopening includes earlier changes once, even when the remaining words are unchanged.
- Open *tour* with two matches and no selection. Clear choice is absent. Choose *la tour* and Clear choice appears. Clear it and the action disappears immediately. Save and reopen to verify it stays absent.
- A Spanish **deck** shows no linking anywhere.
- A single candidate contradicting **gender** or **part of speech** needs confirmation. No automatic **link** is written. The candidate is available offline in the **Library**.
- *les Touaregs* and *les Berbères* each offer the noun before the adjective. An inferred **article** alone leaves both choices. Explicit noun hints on **import** select the sole compatible noun. A recorded [**irregular**](../../glossary.md#irregular) plural remains linked after reopening.
- *café* ranks *café* before *cafe* even with a conflicting **gender** hint. Both remain available.
- [German and French word mapping](../note-importing/behaviour.md#german-and-french-word-mapping). For `essen` with `verb` and one noun and one verb candidate, select the verb even when ranked second. Preserve both choices. Without explicit hints require a choice.
- `anfangen` with `verb.separable` and `erinnern` with `verb.reflexive` use the German verb paradigm. A mixed-use verb remains eligible. Two otherwise matching verbs, one with unknown separability, remain ambiguous.
- [French examples](../../../tests/fixtures/note-import/fr-de.csv). Verify `impériale` and `impériaux` against `impérial`. One adjective **link** can supply `impériales` even though the file omits it. The artisan pair checks each noun independently.
- `se perdre (dans qc)`, suggests reflexive `perdre`. `des milliers de (personnes/choses)`, stays unlinked. An unverified slash pair never triggers first-word linking.

## Open questions

- **Base-language side.** Linking *die Oase* to the German **lexeme** would let **cards** show *die Oasen*. Proposed: link the target side only in this spec, but include the side in the **link** **event** so the base side can be added without migrating data.
