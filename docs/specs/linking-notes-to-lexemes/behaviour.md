# Linking notes to lexemes

Status: current. [Implementation](implementation.md).

## Purpose

I can practise [**gender**](../../glossary.md#gender), plurals and [**conjugation**](../../glossary.md#conjugation) without typing in the forms. Linking a [**note**](../../glossary.md#note) to a [**lexeme**](../../glossary.md#lexeme) gives the app the word's [**part of speech**](../../glossary.md#part-of-speech), **gender** and [**inflected forms**](../../glossary.md#inflected-form). The data comes from a [**lexicon**](../../glossary.md#lexicon) [published with the app](../publishing-lexicons/behaviour.md) for the [**target language**](../../glossary.md#target-language).

## Choose a word

The [deck’s target language](../managing-decks/behaviour.md#deck-languages) determines the dictionary and language pack for articles, gender and inflected forms. Reversing a vocabulary question leaves that choice unchanged.

- In Add note or Edit note I see grammar hints and dictionary matches under Grammar. Exactly one compatible match links when I save, unless I [unlinked the note](#link-later). My own choice or Clear choice in the same draft takes precedence.
- For *tour* I can choose *la tour* or *le tour* by meaning. If a hint contradicts the only match, it does not link and I see why. I can delete a saved hint, correct the text or choose the word.
- Choosing a word deletes any saved hints it contradicts. I see which ones before I save. Clearing that choice before saving brings them back. An article or other clue in the text stays as I wrote it.
- Saved hints are read-only. I can delete them one at a time. To add one I type a label such as *(f.)* in the target text.
- I can change the entry or keep the current word. I see [Clear choice](../../idle-design-musings.md#forms-and-page-layout) only while an entry is selected. Save commits the decision. Cancel discards it, including [during study](../study-session/behaviour.md#correct-a-note).
- Changing lookup text clears pending suggestions. After 400 ms without changes the editor checks supported single words using cached or online lexicon files. Late results cannot replace a newer choice. If I save before the check finishes, a [later check](#link-later) can link the note.
- If a [dictionary update](#dictionary-updates) finishes while I am editing a note, I keep my choice and can save it. My focus stays on the same word when matches return in a different order.
- If the update removed the word I chose, Save stores nothing and I see why. I keep my draft and choose another word or clear the choice before saving. The app never picks a replacement for me. Cancel keeps the original link.
- With no match, no supported dictionary or no connection I can still save. The note stays unlinked until a [later check](#link-later) or my own choice. Saved entries and completed choices work offline. If saving a link fails, I can retry with my draft and hints intact. If the note saves but its offline choices fail to save, I see what succeeded and can retry saving those choices.

## Review grammar

- In Library I open **Review grammar**. I see the words needing attention, their meanings and the reasons, or “All caught up”.
- Library counts each note requiring a decision once. Review grammar lists those same notes. Include ambiguous or conflicting candidates, explicitly unlinked notes with any candidate lexeme, and links with a conflicting saved hint or a missing, removed or mismatched lexeme. Exclude automatic links in progress, unchecked notes and notes with no candidates and no link.
- I can resolve these directly in the list using the same choices as in the editor. For a conflict I can also delete the wrong hint. If exactly one word then matches, it links, as in the editor.
- Choosing here saves immediately, updates the count and moves focus to the next unresolved word. Undo restores the previous decision and any deleted hints, so an unlinked word returns to the list. Clearing a link also returns it. I can leave a word for later.
- A decision keeps the note text, cards and schedules intact. Only contradicted hints are deleted, together with the decision.
- A failed write keeps my choice for retry. If another window changed the note or link I see its current state without overwriting it.
- Unchecked notes are counted separately. Online checks can add results without taking focus or changing an active choice. A failed check offers retry. They follow the [rules for linking later](#link-later).
- [Study](../../idle-design-musings.md#session-cards) uses the same reasons on the answer side. Ordinary vocabulary practice remains available.

## Import a file

- In the [preview](../note-importing/behaviour.md#import-preview) I see automatic matches and words that need a choice. For example, a feminine noun hint resolves *livre*, *tour* has two matches, an unknown word has none and a phrase is skipped.
- On confirmation the batch saves one link, its dictionary copy and all completed checks with the four notes. Both *tour* choices remain available offline.
- A failed or cancelled online check discards partial results. I can retry or import using local evidence alone.

## Link later

- Notes I add or import offline link once the dictionary is available, with the same result as if I had been online.
- The app checks unlinked notes when it starts, when the connection returns, after a note changes and on **Check now**. If the dictionary cannot be reached, they wait for the next check.
- Each check applies the [same rules](#import-counts) as import. Ambiguous and conflicting notes stay unlinked in Review grammar.
- If I unlinked a note, it stays unlinked until I choose a word or change its target text or hints. Links already saved stay unchanged.
- This also covers notes saved by earlier versions and notes from a restored backup. The Lexicons list in Settings shows how many were linked.

## Dictionary updates

- In Settings → Lexicons I see supported target languages, versions, credits and update status. **Check now** checks once even if pressed twice.
- Updates refresh saved entries and recheck unlinked notes, which can [link them](#link-later). I see how many changed or need attention. Failed checks keep available copies and show retry without inventing a version.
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
| Candidates exist but all contradict the hints | “Needs confirmation”, leave unlinked and keep choices offline |
| Exactly one compatible candidate | Automatically **link** when I import the notes |
| Several compatible candidates | Leave unlinked and offer manual selection |

Hints help find a match. An explicit number hint also guides [vocabulary display](../study-session/behaviour.md). They come from three sources: a grammar column, a label in the target text such as `(m. pl.)`, and wording that implies grammar such as *die Schule* or *former qc*. The [precedence rules](../note-importing/behaviour.md#explicit-and-inferred-grammar) settle conflicts between them. The same rules apply on **import**, Add note and Edit note. Eliminate only proven contradictions in **part of speech**, **gender**, number or supported verb properties. An unknown property remains compatible. A plural form can belong to a singular **lemma**. Apply the same [number disagreement check](../note-editing/behaviour.md#inherited-grammar) as the editor. For example, *Haus* and *haus* marked plural require confirmation when the only recorded plural is *Häuser*. Both *Häuser* and *hauser* qualify. A verb supporting both reflexive and ordinary senses fits a reflexive hint.

Accepted explicit and implied hints both eliminate candidates. If one candidate matches the text but contradicts a hint, leave the **note** unlinked, even when it is the only candidate. For example, *le maison* does not link to feminine *maison*.

| Wording | Implied hint |
| --- | --- |
| *le*, *un*, *der* | Masculine noun |
| *la*, *une*, *eine* | Feminine noun |
| *das* | Neuter noun |
| *ein* | Masculine or neuter noun |
| *l’* | Noun |
| *les*, *des* | Plural noun |
| *die* | Feminine noun when the word matches a **lemma**, or a noun whose recorded plural matches |
| *se*, *s’*, *sich* | Reflexive verb |
| *qn*, *qc*, *jmd*, *etw* and their case forms, such as *jmdn* | Verb |

A conflict between hints and the **lexicon** never blocks saving a **note**, because the **lexicon** can be incomplete. Explicit hints that contradict each other are an [error to correct](../note-importing/behaviour.md#explicit-and-inferred-grammar). Implied hints are worked out from the text each time and never saved. They still leave a choice when several candidates fit, as with *l’*.

Check a shared-spelling pair once, without inferring a specific **gender** from translation order. Check distinct expanded outputs independently. Keep all original candidates available for manual selection, including excluded ones. The linked **lexeme** alone supplies the paradigm for [grammar exercises](../generating-inflected-forms/behaviour.md). Hints cannot supply missing forms or override a paradigm. Preserve conflict safeguards. [Publication coverage](../publishing-lexicons/behaviour.md#r7--changes-and-coverage) counts source entries independently of **import** transformations.


### Published files

The [publication rules](../publishing-lexicons/behaviour.md) define **lexeme** IDs, forms and file grouping. The app reads the language manifest on online startup and **Check now**. It compares the **lexicon version** with saved copies and candidate checks. The Lexicons list in Settings credits Wiktionary contributors and shows the licence. It lists the [**source date**](../../glossary.md#source-date) separately when available. Date-only publications and offline copies remain usable.

Fetch only the files needed for a **lookup**. Once *oasis* has loaded, a second word in the same file and version reuses the cached copy, even offline. A lookup needs a validated manifest and all relevant segments of that version, including any needed for irregular plurals. Apply the same automatic linking rules offline. Without a complete lookup or a saved result for the same input, leave the note unchecked and count it separately.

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
- *qn*, *qc*, *qn/qc* and *qc/qn* in French, and *jmd*, *etw* and their case forms in German, suggest a verb, including in parentheses. Keep a slash inside a placeholder distinct from a slash between headwords. For example, `former (qn/qc)` can look up `former`, while `former/créer qn/qc` stays literal.
- Interpret alternatives according to the [textbook rules](../note-importing/behaviour.md#interpreting-textbook-entries). Never silently select the first spelling of an unresolved expression.
- Anything still containing a space or `...` is not a word and is never looked up. When an edit turns a word into a **phrase**, the next successful check discards its old candidates.
- Match **lemmas** ignoring case and accents. For a plural, also match recorded noun and adjective plurals. Include a **lexeme** once even when both match. Never guess a singular. A linked plural remains a match.
- Rank exact accents on the matching **lemma** or **inflected form** first, ignoring case and equivalent Unicode spellings. Then prefer compatible **part of speech** and **gender**. For a plural, prefer evidence of that plural among otherwise equal candidates. Break ties by **lexeme** ID. Keep every alternative. Ranking cannot turn several candidates into an automatic **link**.

### Backup and restore

- **Backups hold the link events and every saved lexeme.** A **restore** adds **saved lexemes** that this device lacks, or holds in an older version.
- **Purging local data removes saved lexemes and checks too.**

## Decisions

- Only the target side supports linking. Recording the side of each **link** leaves room for base-language practice without rewriting history.

- **Fetch files on demand, not the whole lexicon.** What a person downloads grows with their vocabulary, not the language. Precaching 19 MB (2.2 MB compressed) per language would slow every install.
- **Links are events. Saved lexemes and checks are not.** **Links** record the selected word, including automatic matches. **Lexemes** are published reference data, and checks can be recalculated.
- **Saved lexemes go in backups anyway.** Without them, a **restore** after a **lexicon update** could leave a **link** with no grammar data. The cost is 1–2 kB per linked **note**.

- **The lexicon supplies grammar.** Meanings come from **notes**.
- **Hints are temporary evidence.** They streamline matching. Removing a contradicted hint keeps a linked **note** free of conflicts, so no separate override needs to be remembered.
- **Automatic and deliberate links are stored alike.** Nothing depends on the difference.
- **Being offline only delays linking.** The outcome should not depend on when the dictionary was available. The **event log** already shows which **notes** I unlinked, so later checks can respect that.
- **Compare publication versions.** Nobody edits **lexemes** on a device. The version is only how a device knows its saved copies are older than the published **lexicon**.

## Acceptance examples

- A device holds a date-only copy when the first timestamped publication arrives. Refresh and **restore** keep the newest saved copy, even with cached older files.
- A feminine hint resolves *l’oasis* automatically when there is one compatible match. Save records the link and dictionary copy.
- Choose *la tour* in Review grammar. The count falls by one. Undo restores both choices.
- Change or clear a choice and cancel. The saved word remains. Save the same edit and verify one decision.
- The four entries yield one link. Failure leaves no partial batch.
- A saved entry still works. A new note with complete cached coverage links offline. If one required segment is absent, the note stays unchecked until a complete lookup succeeds. Other notes with complete coverage can still link.
- The old copy remains usable until I choose a replacement or clear it.
- A late result preserves my active choice. A stale write preserves the other window’s decision.
- *livre* is linked to the feminine noun. In Edit note I choose the masculine noun, then a dictionary update finishes. Save links the masculine noun. Cancel leaves the feminine noun linked.
- The same update removes the masculine noun. Save stores nothing and asks for another choice, even if only the feminine noun remains.
- A refresh that fails part-way keeps old versions where not refreshed and finishes at the next online start. Retrying through **Check now** or reopening includes earlier changes once, even when the remaining words are unchanged.
- Open *tour* with two matches and no selection. Clear choice is absent. Choose *la tour* and Clear choice appears. Clear it and the action disappears immediately. Save and reopen to verify it stays absent.
- A Spanish **deck** shows no linking anywhere.
- A single candidate contradicting **gender** or **part of speech** needs confirmation. No automatic **link** is written. The candidate is available offline in the **Library**.
- *les Touaregs* and *les Berbères* each select the sole compatible noun over the adjective, because *les* implies a plural noun. A recorded [**irregular**](../../glossary.md#irregular) plural remains linked after reopening.
- Type *la tour* in Add note and save. It links to the feminine noun and no hint is saved. Bare *tour* leaves both choices.
- *das Essen* links to the noun, *die Schule* to the feminine noun and *former qc* to the verb.
- *le maison* stays unlinked and shows the conflict with feminine *maison*, on import and in Add note. Correct it to *la maison* and save. It links.
- Type *livre (f.)* in Add note and save. The target text becomes *livre*, the feminine noun links and the hint appears in Edit note.
- Imported *maison* has a masculine hint. Delete the hint and save. The feminine noun links automatically. Alternatively choose *la maison*. I see that the masculine hint will go, and saving removes it with the same write.
- Undo that choice in Review grammar. The link is gone, the masculine hint is back and the word is listed again.
- Clear the only match for a note and save. It stays unlinked after a dictionary update, a restart and an edit to its meaning, and Review grammar offers the word. Change its target text and save. A single match links again.
- Import *la maison*, *le maison* and *tour* offline, then reconnect with the app open. Only *la maison* links. The others wait in Review grammar, and further checks change nothing.
- Start online with existing notes that were never linked. Single compatible matches link. A note I had unlinked or declined does not.
- *café* ranks *café* before *cafe* even with a conflicting **gender** hint. Both remain available.
- [German and French word mapping](../note-importing/behaviour.md#german-and-french-word-mapping). For `essen` with `verb` and one noun and one verb candidate, select the verb even when ranked second. Preserve both choices. Without explicit hints require a choice.
- `anfangen` with `verb.separable` and `erinnern` with `verb.reflexive` use the German verb paradigm. A mixed-use verb remains eligible. Two otherwise matching verbs, one with unknown separability, remain ambiguous.
- [French examples](../../../tests/fixtures/note-import/fr-de.csv). Verify `impériale` and `impériaux` against `impérial`. One adjective **link** can supply `impériales` even though the file omits it. The artisan pair checks each noun independently.
- `se perdre (dans qc)`, suggests reflexive `perdre`. `des milliers de (personnes/choses)`, stays unlinked. An unverified slash pair never triggers first-word linking.
