# Linking notes to lexemes

Status: current. [Implementation](implementation.md).

## Purpose

A learner with a German–French [**deck**](../../glossary.md#deck) of 71 textbook words wants [**gender**](../../glossary.md#gender), plural and [**conjugation**](../../glossary.md#conjugation) [**drills**](../../glossary.md#drill) later, without typing grammar in. Linking a [**note**](../../glossary.md#note) to a [**lexeme**](../../glossary.md#lexeme) gives the app the word's [**part of speech**](../../glossary.md#part-of-speech), **gender** and [**inflected forms**](../../glossary.md#inflected-form). The data comes from a [**lexicon**](../../glossary.md#lexicon) [published with the app](../publishing-lexicons/behaviour.md) for the [**target language**](../../glossary.md#target-language).

Linking is always the person's choice:

- They confirm each [**link**](../../glossary.md#lexeme-link), or ask an [**import**](../../glossary.md#import--export) to link words that have exactly one compatible match.
- Every **lexeme link** can be changed, removed or undone.
- A declined suggestion can be reopened.
- A **link** is never removed automatically.

**In scope:** finding matches, linking, unlinking and re-linking, [**lexicon updates**](../../glossary.md#lexicon-update) on the device, and **links** in [**backup**](../../glossary.md#backup) and [**restore**](../../glossary.md#restore).

**Out of scope:** generating **drill** [**cards**](../../glossary.md#card), linking the [**base-language**](../../glossary.md#base-language) side of a **note** (see open questions), [**phrases**](../../glossary.md#phrase), meanings and audio.

## Where it fits

The learner meets linking in the [**Library**](../../glossary.md#library) (J3), at **import** (J4) and on Edit **note** (J5). **Lexicon updates** reach devices by themselves (J6), and **links** travel in **backups** (J7).

```mermaid
flowchart TD
  J3s1["J3.1 Library: 23 notes can be linked"] --> J3s3["J3.3 Link words: l'oasis (f.)"] --> J3s4["J3.4 Link"] --> J3s5["J3.5 Linked. Undo"]
  J3s5 --> J3s6["J3.6 livre: choose one"]
  J4s1["J4.1 Import preview"] --> J4s3["J4.3 Check 4 notes"] --> J4s5["J4.5 Imported and linked"]
  J5s1["J5.1 Edit note: Linked to oasis"] --> J5s3["J5.3 Unlink"]
  J6s1["J6.1 Start online"] --> J6s3["J6.3 Lexicon updated"]
  J7s1["J7.1 Restore on new phone"] --> J7s3["J7.3 Links shown"]
  J3s1 -->|only flagged links| E18["E18 Check links"] --> J5s1
  J3s1 -->|offline| E6["E6 Not yet checked"]
  J3s3 -->|file fails| E7["E7 Lexicon unavailable"]
  J3s4 -->|write fails| E8["E8 Link not saved"]
  J3s4 -->|other window changed link| E9["E9 Link changed elsewhere"]
  J3s4 -->|mispress| E10["E10 Undo"]
  J3s3 -->|Next| E20["E20 Skip for this visit"]
  J3s3 -->|Stop suggestions for this note| E11["E11 Declined"]
  J4s1 -->|no lexicon| E17
  J4s1 -->|offline| E12["E12 Import without linking"]
  J4s3 -->|connection lost| E12
  J4s3 -->|lookup fails| E7
  J4s3 -->|untick or change preview| E19["E19 Discard results"]
  J4s1 -->|leave unticked| E19
  J5s1 -->|target text edited| E13["E13 Text changed"]
  J6s3 -->|linked lexeme removed| E14["E14 No longer in lexicon"]
  J6s1 -->|offline or fails| E15["E15 Update deferred"]
  J7s3 -->|lexeme not found| E16["E16 Linked word not found"]
  J3s1 -->|no lexicon for language| E17["E17 No lexicon"]
```

## Journey J3: Link words from the Library

**Who and when.** Alex has 72 **notes** in a German–French **deck**, mostly from the sample CSV, imported without linking. The app checked them against French **lexicon** `2026-10-01` in the background the last time it was online: 23 have at least one match, 45 have none and 4 were already linked.

**Start.** **Library**.

1. **Alex** opens the **Library**. Above the list it shows "23 **notes** can be linked · **Link words**".
2. **Alex** selects **Link words**.
3. **App** opens the Link words [**sub-page**](../../glossary.md#sub-page). It shows "1 of 23", the **note** "l'oasis (f.) · die Oase", and one choice, "oasis: noun, feminine · plural *oasis*". Each choice has a radio button beside its description in the dialog. The selected row is highlighted. **Link** has focus beside **Previous** and **Next**. A separate action below reads **Stop suggesting links for this note**.
4. **Alex** selects **Link**.
5. **App** saves the **link**, saves the **lexeme** on the device, announces "Linked *l'oasis* to *oasis*. **Undo**" and shows the next **note**.
6. **App** shows "2 of 23", the **note** "la livre · das Pfund", and two choices: "livre: noun, feminine · plural *livres*", already selected because the [**article**](../../glossary.md#article) *la* says feminine, and "livre: noun, masculine · plural *livres*".
7. **Alex** keeps the feminine choice and selects **Link**.
8. **App** saves and moves on as in J3.5. Alex continues through the list.
9. **App** shows "All **notes** checked. 21 linked, 2 skipped." and **Back to Library**.

**End.** 25 **notes** are linked: 4 before and 21 now. The 2 skipped **notes** stay in "can be linked". Each **link** is in the [**event log**](../../glossary.md#event-log), and each linked **lexeme** is saved on this device.

**Paths that leave this journey.** E6, E17 and E18 (J3.1), E7 (J3.3), E8–E10 (J3.5), E11 and E20 (J3.4).

### Choosing a word while editing

Add and Edit offer the same dialog as Link words. After 400 ms without changes, look up a supported single word online. Ignore superseded results. Offline or failed lookups leave local editing available. A selection previews inherited grammar and applies on Save. Changing the lookup input clears it. Cancel leaves the note untouched. If an edited note saves but linking fails, report that the note was saved and the link needs attention.

In a list, Next skips without writing. Previous revisits skipped notes. Undo reverses the last saved decision.

## Journey J4: Import and link single matches

**Who and when.** Alex **imports** four [**rows**](../../glossary.md#row) into an empty French **deck**. The **lexicon** has masculine and feminine nouns for *livre*, two candidates for *tour* and none for *Zorvane*. The fourth entry is a **phrase**.

**Start.** Data › **Import** **notes**, online at the [**import preview**](../../glossary.md#import-preview) for [**note** **import**](../note-importing/behaviour.md#import-preview).

1. **App** shows "Link words that have exactly one compatible match in the French **lexicon**", unticked.
2. **Person** ticks the checkbox.
3. **App** disables **Import 4 notes** and checks the four **notes**. Explicit feminine noun hints select one *livre*. Bare *tour* remains ambiguous. The app announces “1 will be linked. 1 has several matches. 1 has none. 1 phrase skipped.” It enables **Import 4 notes**.
4. **Person** selects **Import 4 notes**.
5. **App** saves the **deck**, four **notes**, their **cards**, one **link**, its [**saved lexeme**](../../glossary.md#saved-lexeme) and all completed checks atomically. It announces “4 notes added, 1 linked.”

**End.** Edit **note** marks *livre* “linked on import”. Both *tour* candidates are available offline in the **Library**. The other two **notes** remain unlinked.

**Paths that leave this journey.** E17 (J4.1), E7 (J4.3), E12 and E19 (J4.1–J4.4), and the [**import** exception paths](../note-importing/behaviour.md#exception-paths) for leaving, changing the preview or failing to save.

## Journey J5: Change, unlink or re-link a note

**Who and when.** Alex sees that *la chaîne* was linked on **import**, then wonders about *le droit*.

**Start.** Edit **note** for "la chaîne · die Kette".

1. **App** shows the [explicit and inherited grammar](../note-editing/behaviour.md#inherited-grammar) under "Word (optional)" and a "**Lexeme link**" section below it: "Linked to *chaîne*: noun, feminine · plural *chaînes* · linked on **import**", with **Change** and **Unlink**.
2. **Alex** selects **Change**.
3. **App** lists every match for *chaîne*, with the current one selected.
4. **Alex** keeps it and closes the list. Nothing changes.
5. **Alex** opens Edit **note** for "le droit · das Recht", which Alex linked to the adjective *droit* by mistake.
6. **Alex** selects **Change**, chooses "droit: noun, masculine" and confirms.
7. **App** saves the new **link** and shows "Linked to *droit*: noun, masculine".
8. **Alex** opens Edit **note** for "la plaine · die Ebene", which was declined by mistake. It shows "Not linked. Suggestions are off for this **note**." with **Find a word**.
9. **Alex** selects **Find a word**, chooses "plaine: noun, feminine" and confirms.
10. **App** saves the **link** and shows "Linked to *plaine*: noun, feminine".

**End.** Each change is one [**event**](../../glossary.md#event), and the latest one counts. **Unlink** works the same way and returns the **note** to "can be linked". None of this changes the **note**'s text, its **cards** or their schedules.

**Paths that leave this journey.** E8 and E9 (J5.7, J5.10), E13 (J5.1).

## Journey J6: Receive a lexicon update

**Who and when.** Alex has 61 linked French **notes** saved against `2026-10-01`. French **lexicon** `2027-04-10T09:00:00.000Z` was deployed yesterday.

**Start.** Alex opens the app online.

1. **App** fetches the French manifest in the background and sees version `2027-04-10T09:00:00.000Z`.
2. **App** refreshes the 61 **saved lexemes** from the new files and re-checks the 22 **notes** that had no match.
3. **App** shows on Data, under "Lexicons": "French: updated to 2027-04-10T09:00:00.000Z. 2 linked words changed. 1 more **note** can be linked."

Data shows **Check now** beside the “Lexicons” heading. Each supported **target language** has a compact list row with its update status, version when known and Wiktionary credit. Thin dividers separate the rows. The result stays visible for the session. While a check runs, the button stays in place and ignores repeat presses. A first failed check shows “Could not check for updates.” without a version when none is known.

**End.** **Saved lexemes** and checks use `2027-04-10T09:00:00.000Z`. **Links**, **notes** and the **event log** are unchanged.

**Paths that leave this journey.** E14 (J6.2), E15 (J6.1–J6.2).

## Journey J7: Restore links on a new phone

**Who and when.** Alex **restores** a **backup** with 61 linked **notes** onto a new phone that has no data.

**Start.** Data › **Restore** **backup**, after the [**restore preview**](../../glossary.md#restore-preview).

1. **Alex** confirms the [**restore**](../restore-backup/behaviour.md).
2. **App** adds the **events**, which include the **link** **events**, and the 61 **saved lexemes** from the **backup**.
3. **App** shows the **notes** in the **Library**. Each Edit **note** shows its **link** from the saved copy without fetching anything.
4. **App** refreshes the **saved lexemes** at the next online start, as in J6.

**End.** All 61 **links** work, even offline.

**Paths that leave this journey.** E16 (J7.3).

## Exception paths

### E6: Notes not yet checked

- **Branches from:** J3.1. **When:** Some **notes** were added while offline, or their **lexicon** files cannot be fetched now.
- **Path:**
  1. **App** shows "23 **notes** can be linked · 12 not yet checked. Connect to the internet to check them."
- **Ends:** J3.1. **Notes** that are already checked can be linked. The rest are checked at the next online start.

### E7: Lexicon unavailable

- **Branches from:** J3.3, J4.3. **When:** A **lexicon** file returns an error, is invalid or the [**lexicon version**](../../glossary.md#lexicon-version) changes during an **import** check.
- **Path:**
  1. **App** reports unexpected failures for diagnosis. In Link words it shows "Could not load the **lexicon**. **Retry**". In **import** it discards partial results, unticks the checkbox and shows "Could not check words. **Import** without linking, or try again." Ticking the box retries the entire check.
- **Ends:** J3.3 after a retry, or J4.1 with the checkbox unticked. Nothing is saved.

### E8: Link not saved

- **Branches from:** J3.5, J5.7, J5.10. **When:** Local storage rejects the write.
- **Path:**
  1. **App** keeps the **note** and the choice on screen and shows "Could not save the **link**. Try again."
- **Ends:** J3.4 or J5.6. Neither the **link** nor the **lexeme** is saved.

### E9: Link changed in another window

- **Branches from:** J3.5, J5.7, J5.10. **When:** Since the page loaded, another window linked, unlinked or declined the **note**, edited its target text or grammar, or deleted it.
- **Path:**
  1. **App** does not save and shows "This **note** or its **link** changed in another window", followed by the current state.
- **Ends:** J3.6 for the next **note**, or J5.1 showing the current state. Nothing is saved.

### E10: Undo

- **Branches from:** J3.5, and the decline in E11. **When:** Alex selects **Undo** before making the next decision.
- **Path:**
  1. **App** returns the **note** to how it was, shows it again, and announces "Undone".
- **Ends:** J3.3 for that **note**. The **link** and the undo are both **events**. The **saved lexeme** stays as reference data.

### E11: Stop suggesting links for this note

- **Branches from:** J3.4. **When:** Alex selects **Stop suggesting links for this note**.
- **Path:**
  1. **App** saves the decline, announces "Won't suggest a **link** for *l'oasis* again. **Undo**" and shows the next **note**.
- **Ends:** J3.6. The **note** leaves "can be linked". It can be reopened with **Find a word** on Edit **note** (J5.8).

### E20: Next

- **Branches from:** J3.4. **When:** Alex selects **Next**.
- **Path:**
  1. **App** counts the **note** as skipped for this visit and advances without saving a decision.
- **Ends:** J3.6 or J3.9 at the end of the list. The **note** remains eligible next time Alex opens Link words.

### E12: Import without linking

- **Branches from:** J4.1–J4.4. **When:** The device is offline before confirmation.
- **Path:**
  1. **App** discards any results, ignores late replies, makes no further requests, unticks and disables the checkbox and shows "Linking needs a connection. You can link words later from the **Library**."
- **Ends:** [Ordinary **import**](../note-importing/behaviour.md#journey-j1-import-notes) at J1.5. Nothing is saved until confirmation. **Notes** imported offline are checked at the next online start. Reconnecting enables the checkbox without selecting it.

### E13: Target text edited after linking

- **Branches from:** J5.1. **When:** The cleaned target text no longer matches the linked [**lemma**](../../glossary.md#lemma), for example "le droit" edited to "la loi".
- **Path:**
  1. **App** keeps the **link** and shows "Linked to *droit*. This no longer matches the target text." with **Change** and **Unlink**. The **note** is listed in Link words under "Check **links**".
- **Ends:** J5.2 or J5.1. The **link** is unchanged until Alex chooses.

### E14: Linked lexeme no longer in the lexicon

- **Branches from:** J6.2. **When:** A **lexicon update** removes the ID of a **saved lexeme**.
- **Path:**
  1. **App** keeps the saved copy and marks it. Edit **note** shows "Linked to *oasis*: noun, masculine. No longer in the **lexicon**." If there is a match with the same **lemma** it adds "The **lexicon** now has *oasis*: noun, feminine. **Change link**". The **note** is listed in Link words under "Check **links**".
- **Ends:** J5.1. The **link** and saved copy stay until Alex chooses.

### E15: Lexicon update deferred

- **Branches from:** J6.1–J6.2. **When:** The device is offline, or a manifest or file cannot be fetched.
- **Path:**
  1. **App** keeps every **saved lexeme** and its version. Data shows "French: 2026-10-01. Could not check for updates." with **Check now**.
- **Ends:** J6.1 at the next online start, or after **Check now**. **Lexemes** already refreshed keep their new version. The final counts include changes saved on earlier attempts for the same language and version. A different version starts its own counts.

### E16: Linked word not found

- **Branches from:** J7.3. **When:** A linked **note** has no saved copy, because the **backup** predates linking or was made by an older version, and the **lexicon** no longer has the ID.
- **Path:**
  1. **App** shows the **lexeme** ID on Edit **note**, "Linked to fr:oasis:noun:m. Word not found in the **lexicon**.", with **Change** and **Unlink**. The **note** is listed under "Check **links**".
- **Ends:** J5.1. The **link** is unchanged.

### E17: No lexicon for the language

- **Branches from:** J3.1, J4.1. **When:** No **lexicon** has been published for the **deck**'s **target language**, for example Spanish.
- **Path:**
  1. **App** shows no linking prompt in the **Library**, no checkbox in the **import preview** and no "Word" section on Edit **note**.
- **Ends:** The **Library** or **import**, unchanged.

### E18: Only flagged links remain

- **Branches from:** J3.1. **When:** No **notes** can be linked and at least one **link** needs checking.
- **Path:**
  1. **App** shows **Check links** above the **Library** list.
  2. **Alex** selects **Check links**.
  3. **App** opens Link words directly at the flagged **notes** and shows why each needs checking.
  4. **Alex** opens a **note** in the shared dialog. Previous and Next move between flagged notes. Unlink applies to the displayed note. Link appears only for alternative matches. Edit note opens the full editor.
- **Ends:** J5.1 when Edit note is selected. No **links** or **notes** have changed.

### E19: Import without opting in or discard a check

- **Branches from:** J4.1–J4.4. **When:** The person leaves the box unticked, unticks it during or after checking, or changes the file, delimiter or either language.
- **Path:**
  1. **App** clears the counts and proposed **links**, ignores late results and errors, and leaves linking unticked. An unchanged preview permits ordinary **import** immediately.
  2. **App** requires a fresh opt-in for each recalculated preview, including after a **deck** language conflict.
- **Ends:** The [**import preview**](../note-importing/behaviour.md#import-preview) or file picker. Nothing is saved. Leaving the page also discards the check.

## Reference

### Import counts

Use the [final import preview](../note-importing/behaviour.md#interpreting-textbook-entries). A blocking error prevents saving. Count each retained **note** once after expansion and duplicate removal. Skip literal alternatives and **phrases**. Use one of these outcomes per eligible **note**.

| Evidence | Outcome |
| --- | --- |
| No candidates | No match, leave unlinked |
| Candidates exist but all contradict explicit hints | “Needs confirmation”, leave unlinked and keep choices offline |
| Exactly one compatible candidate | Automatically **link** only with J4 consent |
| Several compatible candidates | Leave unlinked and offer manual selection |

Explicit [**note grammar**](../../glossary.md#note-grammar) records intended usage independently of a **link**. Eliminate only proven contradictions in **part of speech**, **gender**, number or supported verb properties. An unknown property remains compatible. A plural form can belong to a singular **lemma**. Apply the same [number disagreement check](../note-editing/behaviour.md#inherited-grammar) as the editor. For example, *Haus* and *haus* marked plural require confirmation when the only recorded plural is *Häuser*. Both *Häuser* and *hauser* qualify. A verb supporting both reflexive and ordinary senses fits a reflexive hint. Ambiguous **articles** and other inferred hints can rank choices but cannot eliminate alternatives. Only contradictory [explicit grammar](../note-importing/behaviour.md#explicit-and-inferred-grammar) blocks **import** on grammar grounds. In both German and French, use compatible clues to rank candidates and ignore conflicting inferences. A pronoun alone cannot exclude a non-reflexive candidate. A disagreement with the **lexicon** alone never blocks saving an unlinked **note**.

Check a shared-spelling pair once, without inferring a specific **gender** from translation order. Check distinct expanded outputs independently. Keep all original candidates available for manual selection, including excluded ones. The linked **lexeme** alone supplies the paradigm for [grammar exercises](../generating-inflected-forms/behaviour.md). Hints cannot supply missing forms or override a paradigm. Preserve conflict safeguards. [Publication coverage](../publishing-lexicons/behaviour.md#r7--changes-and-coverage) counts source entries independently of **import** transformations.


### Published files

The [publication rules](../publishing-lexicons/behaviour.md) define **lexeme** IDs, forms and file grouping. The app reads the language manifest on online startup and **Check now**. It compares the **lexicon version** with saved copies and candidate checks. The Lexicons list on Data credits Wiktionary contributors and shows the licence. It lists the [**source date**](../../glossary.md#source-date) separately when available. Date-only publications and offline copies remain usable.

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
- Rank exact accents on the matching **lemma** or **inflected form** first, ignoring case and equivalent Unicode spellings. Then prefer compatible **part of speech** and **gender**. For a plural, prefer evidence of that plural among otherwise equal candidates. Break ties by **lexeme** ID. Preselect the first candidate and keep every alternative. Ranking cannot turn several candidates into an automatic **link**.

### Background checks during Link words

When checking finishes, an empty or completed list shows newly matched **notes** and focuses **Link**. An active choice stays selected and keeps focus. New matches wait until the current list ends. Skipped **notes** stay skipped for this visit, and the last decision remains available to undo.

### Link states

On Edit note, a border groups the “Lexeme link” heading, details, choices and link actions. **Save** and **Cancel** sit below and outside this group.

| State | Shown on Edit **note** | Listed in Link words |
| --- | --- | --- |
| Not checked | Nothing | Counted as "not yet checked" |
| No match | "No match in the French **lexicon** 2026-10-01" | No |
| Can be linked | "Link to a word?" with the choices | Yes |
| Linked | "Linked to …", plus "linked on **import**" where it applies | Under "Check **links**" when it no longer matches, is not in the **lexicon**, or is not found |
| Declined | "Not linked. Suggestions are off for this **note**." with **Find a word** | No |

Linked, declined and unlinked are the person's decisions. They are **events**, so they [**sync**](../../glossary.md#sync) and go in **backups**. Checks and **saved lexemes** are kept on the device only, and are recalculated or fetched again after a **lexicon update** or text edit.

### Backup and restore

- **Backups hold the link events and every saved lexeme.** A **restore** adds **saved lexemes** that this device lacks, or holds in an older version.
- **Purging local data removes saved lexemes and checks too.**

## Decisions

- **Fetch files on demand, not the whole lexicon.** What a person downloads grows with their vocabulary, not the language. Precaching 19 MB (2.2 MB compressed) per language would slow every install.
- **Links are events. Saved lexemes and checks are not.** **Links** are the person's decisions. **Lexemes** are published reference data, and checks can be recalculated.
- **Saved lexemes go in backups anyway.** Without them, a **restore** after a **lexicon update** could leave a **link** with no grammar data (E16). The cost is 1–2 kB per linked **note**.
- **Never unlink automatically.** A removed or changed **lexeme** is flagged under "Check **links**". The person decides.
- **Undo, Unlink and Find a word everywhere.** A mispress never permanently fixes or blocks a **link**.
- **Auto-link at import is opt-in and only for a single compatible match.** Ticking the box is the confirmation. Several compatible matches and dictionary disagreements always need a choice. Auto-linked **notes** are marked "linked on **import**" so they can be checked.
- **The lexicon supplies grammar.** Meanings come from **notes**.
- **Compare publication versions.** Nobody edits **lexemes** on a device. The version is only how a device knows its saved copies are older than the published **lexicon**.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 3c | J6, J7 | A device holds a date-only copy when the first timestamped publication arrives. Refresh and **restore** keep the newest saved copy, even with cached older files. |
| 4 | J3 | *l'oasis (f.)* offers one choice. *la livre* offers two, with the feminine one preselected. Link saves one **event** and one **saved lexeme**. The count drops by one. |
| 5 | J3, E20 | A skipped **note** returns on the next visit. Keyboard only: Link, Next, Stop suggesting **links** for this **note** and Undo all work, and focus moves to the next **note**'s **Link**. |
| 6 | J4 | With consent the four-entry example commits one **link**. *tour* remains available offline. Without consent save no **links**. Failed saves leave no partial data. |
| 7 | J5 | Change, Unlink and Find a word each write one **event**. **Cards** and schedules are unchanged. |
| 8 | J6 | After a **lexicon update**, **saved lexemes** carry the new version, changed counts are shown, and previously unmatched **notes** are re-checked. |
| 9 | J7 | **Restore** the **backup** on an empty device while offline. Every **link** shows from its saved copy. |
| 12 | E6, E12 | Offline: the **Library** shows "not yet checked", and the **import** checkbox is disabled. Already checked **notes** can be linked offline. **Import** fetches nothing and creates no **links**. |
| 13 | E7 | A 500 response or malformed file is reported once. Retry works, and nothing is saved. |
| 14 | E8, E9 | A failing write, or a **link** changed in another window, saves nothing and keeps or refreshes the shown state. |
| 15 | E10, E11 | Undo after Link and after Stop suggesting **links** for this **note** restores the previous state. A declined **note** is not offered again until Find a word. |
| 16 | E13, E14, E16 | Each case keeps the **link**, shows the message and lists the **note** under "Check **links**". |
| 17 | E15 | A refresh that fails part-way keeps old versions where not refreshed and finishes at the next online start. Retrying through **Check now** or reopening includes earlier changes once, even when the remaining words are unchanged. |
| 18 | E17 | A Spanish **deck** shows no linking anywhere. |
| 19 | E18 | With zero suggestions and a removed **lexeme**, Check **links** opens the flagged list from the **Library**. The **note** opens in Edit **note** with its **link** intact. |
| 20 | J3 with E6 | Reopen Link words during checking. Matches appear without navigating away. Completing a check during a choice preserves that choice, and finishing the list reveals new matches without repeating skipped **notes**. |
| 21 | E19 | Untick during **lookup**, then tick again. A late success or failure from the first check cannot change the second. Unticking after completion removes all proposed **links**. |
| 22 | J4 with E12 | Disconnect during or after checking. The linking counts clear, ordinary **import** remains available and reconnecting does not restart **lookup**. |
| 23 | J4 | A single candidate contradicting **gender** or **part of speech** needs confirmation. No **link** is written. Its candidate is available offline in the **Library**. |
| 24 | J3, J4, J5 | *les Touaregs* and *les Berbères* each offer the noun before the adjective. An inferred **article** alone leaves both choices. Explicit noun hints on **import** select the sole compatible noun. A recorded [**irregular**](../../glossary.md#irregular) plural remains linked after reopening. |
| 25 | J3 | *café* ranks *café* before *cafe* even with a conflicting **gender** hint. Both remain available. |
| 26 | J4 | [German and French word mapping](../note-importing/behaviour.md#german-and-french-word-mapping). For `essen` with `verb` and one noun and one verb candidate, select the verb even when ranked second. Preserve both choices. Without explicit hints require a choice. |
| 27 | J4 | `anfangen` with `verb.separable` and `erinnern` with `verb.reflexive` use the German verb paradigm. A mixed-use verb remains eligible. Two otherwise matching verbs, one with unknown separability, remain ambiguous. |
| 28 | J4 | [French examples](../../../tests/fixtures/note-import/fr-de.csv). Verify `impériale` and `impériaux` against `impérial`. One adjective **link** can supply `impériales` even though the file omits it. The artisan pair checks each noun independently. |
| 29 | J4 | `se perdre (dans qc)`, suggests reflexive `perdre`. `des milliers de (personnes/choses)`, stays unlinked. An unverified slash pair never triggers first-word linking. |

## Open questions

1. **Base-language side.** Linking *die Oase* to the German **lexeme** would let **cards** show *die Oasen*. Proposed: link the target side only in this spec, but include the side in the **link** **event** so the base side can be added without migrating data.
