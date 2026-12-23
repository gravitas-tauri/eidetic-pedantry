# Linking notes to lexemes

Status: current. Feeds [inflected form generation](../generating-inflected-forms/behaviour.md). See the [implementation](implementation.md).

## Purpose

A learner with a German–French deck of 71 textbook words wants gender, plural and conjugation drills later, without typing grammar in. Linking a note to a **lexeme** gives the app the word's part of speech, gender and inflected forms. The data comes from a **lexicon** that the maintainer builds from Wiktionary and publishes with the app.

Linking is always the person's choice:

- They confirm each link, or ask an import to link words that have exactly one match.
- Every link can be changed, removed or undone.
- A declined suggestion can be reopened.
- A link is never removed automatically.

**In scope:** building and updating the lexicon, finding matches, linking, unlinking and re-linking, lexicon updates on the device, and links in backup and restore.

**Out of scope:** generating drill cards, linking the base-language side of a note (see open questions), phrases, meanings and audio.

The spec is implemented in pieces. See the [implementation](implementation.md).

## Where it fits

The maintainer publishes the lexicon outside the app (J1, J2). The learner meets linking in the Library (J3), at import (J4) and on Edit note (J5). Lexicon updates reach devices by themselves (J6), and links travel in backups (J7).

```mermaid
flowchart TD
  J1s1["J1.1 npm run lexicon:update -- fr"] --> J1s6["J1.6 Commit lexicon"]
  J2s1["J2.1 Rebuild one language"] --> J2s4["J2.4 Change report"] --> J2s5["J2.5 Commit"]
  J3s1["J3.1 Library: 23 notes can be linked"] --> J3s3["J3.3 Link words: l'oasis (f.)"] --> J3s4["J3.4 Link"] --> J3s5["J3.5 Linked. Undo"]
  J3s5 --> J3s6["J3.6 livre: choose one"]
  J4s1["J4.1 Import preview"] --> J4s3["J4.3 Check 71 notes"] --> J4s5["J4.5 Imported and linked"]
  J5s1["J5.1 Edit note: Linked to oasis"] --> J5s3["J5.3 Unlink"]
  J6s1["J6.1 Start online"] --> J6s3["J6.3 Lexicon updated"]
  J7s1["J7.1 Restore on new phone"] --> J7s3["J7.3 Links shown"]
  J1s1 -->|download or read fails| E1["E1 Update stops"]
  J1s1 -->|bad lines| E2["E2 Skip bad lines"]
  J1s1 -->|nothing found| E3["E3 No lexemes"]
  J1s6 -->|headwords missing| E4["E4 Coverage gaps"]
  J2s1 -->|unchanged content| E21["E21 Keep existing publication"]
  J2s1 -->|comparison or write fails| E22["E22 Stop publication"]
  J1s1 -->|validation or write fails| E22
  J2s4 -->|lexemes removed| E5["E5 Removed lexemes"]
  J3s1 -->|only flagged links| E18["E18 Check links"] --> J5s1
  J3s1 -->|offline| E6["E6 Not yet checked"]
  J3s3 -->|file fails| E7["E7 Lexicon unavailable"]
  J3s4 -->|write fails| E8["E8 Link not saved"]
  J3s4 -->|other window changed link| E9["E9 Link changed elsewhere"]
  J3s4 -->|mispress| E10["E10 Undo"]
  J3s3 -->|Skip for now| E20["E20 Skip for this visit"]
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

## Journey J1: Create the French lexicon

**Who and when.** The maintainer, on 2026-11-02, with no French lexicon published. The current Wiktionary extract is dated 2026-10-01.

**Start.** A terminal at the repository root on a feature branch.

1. **Maintainer** runs `npm run lexicon:update -- fr`.
2. **Script** downloads `raw-wiktextract-data.jsonl.gz` (2.9 GB) from kaikki.org into `data-src/`, which git ignores, and shows progress. It skips the download if a file with the same source date is already there.
3. **Script** reads the file line by line and keeps French single-word nouns, verbs and adjectives that are headwords. From each it keeps only the [lexeme fields](#lexemes): no meanings, pronunciation or etymology.
4. **Script** writes [the published files](#published-files) to `public/lexicon/fr/`: `manifest.json` and one file per two-letter start, under `2026-11-02T091530.000Z/`, for example `oa.json`, `pr.json`, `re-a.json`.
5. **Script** shows a summary: "French lexicon 2026-11-02T09:15:30.000Z: 44,315 nouns, 7,908 verbs, 18,377 adjectives in 650 files, 19.2 MB. Skipped: 10,717,404 other languages, 19,044 other parts of speech, 300,268 inflected-form entries, 13,345 phrases, 241 nouns with no gender." It lists any inflected forms it could not map. It then runs the [coverage check](#coverage-check) on every CSV in `data/fr-*/` and shows "Coverage data/fr-de/a-plus-2-unite-2.csv: 57 of 71 found (13 several matches, 11 not words, 3 not found, 0 disagreements)." with the rows not found.
6. **Maintainer** reads the coverage report and commits `public/lexicon/fr/`.

**End.** The next deploy publishes French lexicon version `2026-11-02T09:15:30.000Z`. Devices start using it at their next online start (J6).

**Paths that leave this journey.** E1 (J1.2–J1.3), E2 and E3 (J1.3), E4 (J1.5), E22 (J1.4).

## Journey J2: Update the French lexicon

**Who and when.** The maintainer, on 2027-04-10, after kaikki.org publishes an extract dated 2027-04-01. French lexicon `2026-11-02T09:15:30.000Z` is published.

**Start.** A terminal at the repository root on a feature branch.

1. **Maintainer** runs `npm run lexicon:update -- fr`.
2. **Script** builds the files and indexes as in J1.2–J1.4. The content differs, so it replaces the previous publication with `2027-04-10T090000.000Z/`.
3. **Script** shows the summary and coverage report as in J1.5.
4. **Script** compares the two versions and shows, for example, "Changes: 312 added, 4 removed, 87 changed." Below that it lists every removed lexeme ID and the first 50 changed ones with what changed, for example "Changed fr:oasis:noun:f: forms.pl".
5. **Maintainer** reviews the report and commits.

**End.** The next deploy publishes `2027-04-10T09:00:00.000Z`. A lexeme that is still in the lexicon keeps its ID.

**Paths that leave this journey.** E1–E3, E21 and E22 (J2.2), E5 (J2.4).

## Journey J3: Link words from the Library

**Who and when.** Alex has 72 notes in a German–French deck, mostly from the sample CSV, imported without linking. The app checked them against French lexicon `2026-10-01` in the background the last time it was online: 23 have at least one match, 45 have none and 4 were already linked.

**Start.** Library.

1. **Alex** opens the Library. Above the list it shows "23 notes can be linked · **Link words**".
2. **Alex** selects **Link words**.
3. **App** opens the Link words sub-page. It shows "1 of 23", the note "l'oasis (f.) · die Oase", and one choice, "oasis: noun, feminine · plural *oasis*". Each choice has a radio button beside its description. The selected row is highlighted. **Link** has focus beside **Skip for now**. A separate action below reads **Stop suggesting links for this note**.
4. **Alex** selects **Link**.
5. **App** saves the link, saves the lexeme on the device, announces "Linked *l'oasis* to *oasis*. **Undo**" and shows the next note.
6. **App** shows "2 of 23", the note "la livre · das Pfund", and two choices: "livre: noun, feminine · plural *livres*", already selected because the article *la* says feminine, and "livre: noun, masculine · plural *livres*".
7. **Alex** keeps the feminine choice and selects **Link**.
8. **App** saves and moves on as in J3.5. Alex continues through the list.
9. **App** shows "All notes checked. 21 linked, 2 skipped." and **Back to Library**.

**End.** 25 notes are linked: 4 before and 21 now. The 2 skipped notes stay in "can be linked". Each link is in the event log, and each linked lexeme is saved on this device.

**Paths that leave this journey.** E6, E17 and E18 (J3.1), E7 (J3.3), E8–E10 (J3.5), E11 and E20 (J3.4).

## Journey J4: Import and link single matches

**Who and when.** Alex imports a copy of [the 71-row sample](../../../data/fr-de/a-plus-2-unite-2.csv). The deck is empty, the target is French, the base is German and the published French lexicon is `2026-10-01`.

**Start.** Data › Import notes, online at the [import preview](../note-importing/behaviour.md#import-preview).

1. **App** shows "Link words that have exactly one match in the French lexicon", unticked.
2. **Person** ticks the checkbox.
3. **App** disables **Import 71 notes**, announces "Checking 71 notes…" and fetches the lexicon files needed for the [eligible words](#import-counts). It announces "44 will be linked. 13 have several matches and 3 have none. 11 were skipped because they are not single words. You can link words later from the Library." It enables **Import 71 notes**.
4. **Person** selects **Import 71 notes**.
5. **App** saves the deck, notes, recognition cards, 44 links and their saved lexemes in one atomic batch and announces "71 notes added, 44 linked."

**End.** Edit note marks the 44 links "linked on import". The 13 notes with several matches appear in "can be linked" (J3) without another online lookup. The other 14 notes stay unlinked.

**Paths that leave this journey.** E17 (J4.1), E7 (J4.3), E12 and E19 (J4.1–J4.4), and the [import exception paths](../note-importing/behaviour.md#exception-paths) for leaving, changing the preview or failing to save.

## Journey J5: Change, unlink or re-link a note

**Who and when.** Alex sees that *la chaîne* was linked on import, then wonders about *le droit*.

**Start.** Edit note for "la chaîne · die Kette".

1. **App** shows the note grammar under "Word (optional)" and a "Lexeme link" section below it: "Linked to *chaîne*: noun, feminine · plural *chaînes* · linked on import", with **Change** and **Unlink**.
2. **Alex** selects **Change**.
3. **App** lists every match for *chaîne*, with the current one selected.
4. **Alex** keeps it and closes the list. Nothing changes.
5. **Alex** opens Edit note for "le droit · das Recht", which Alex linked to the adjective *droit* by mistake.
6. **Alex** selects **Change**, chooses "droit: noun, masculine" and confirms.
7. **App** saves the new link and shows "Linked to *droit*: noun, masculine".
8. **Alex** opens Edit note for "la plaine · die Ebene", which was declined by mistake. It shows "Not linked. Suggestions are off for this note." with **Find a word**.
9. **Alex** selects **Find a word**, chooses "plaine: noun, feminine" and confirms.
10. **App** saves the link and shows "Linked to *plaine*: noun, feminine".

**End.** Each change is one event, and the latest one counts. **Unlink** works the same way and returns the note to "can be linked". None of this changes the note's text, its cards or their schedules.

**Paths that leave this journey.** E8 and E9 (J5.7, J5.10), E13 (J5.1).

## Journey J6: Receive a lexicon update

**Who and when.** Alex has 61 linked French notes saved against `2026-10-01`. French lexicon `2027-04-10T09:00:00.000Z` was deployed yesterday.

**Start.** Alex opens the app online.

1. **App** fetches the French manifest in the background and sees version `2027-04-10T09:00:00.000Z`.
2. **App** refreshes the 61 saved lexemes from the new files and re-checks the 22 notes that had no match.
3. **App** shows on Data, under "Lexicons": "French: updated to 2027-04-10T09:00:00.000Z. 2 linked words changed. 1 more note can be linked."

Data lists each supported target language under “Lexicons” with the Wiktionary credit and **Check now**. The result stays visible for the session. While a check runs, the button stays in place and ignores repeat presses. A first failed check shows “Could not check for updates.” without a version when none is known.

**End.** Saved lexemes and checks use `2027-04-10T09:00:00.000Z`. Links, notes and the event log are unchanged.

**Paths that leave this journey.** E14 (J6.2), E15 (J6.1–J6.2).

## Journey J7: Restore links on a new phone

**Who and when.** Alex restores a backup with 61 linked notes onto a new phone that has no data.

**Start.** Data › Restore backup, after the restore preview.

1. **Alex** confirms the [restore](../restore-backup/behaviour.md).
2. **App** adds the events, which include the link events, and the 61 saved lexemes from the backup.
3. **App** shows the notes in the Library. Each Edit note shows its link from the saved copy without fetching anything.
4. **App** refreshes the saved lexemes at the next online start, as in J6.

**End.** All 61 links work, even offline.

**Paths that leave this journey.** E16 (J7.3).

## Exception paths

### E1: Lexicon update stops

- **Branches from:** J1.2–J1.3, J2.2. **When:** The download fails, or the file cannot be read or is not gzipped JSON Lines.
- **Path:**
  1. **Script** stops and shows "Cannot read <file>: <reason>". After a failed download it adds "Run again to resume."
- **Ends:** End of task. `public/lexicon/fr/` is unchanged.

### E2: Bad lines in the source

- **Branches from:** J1.3, J2.2. **When:** A line is not valid JSON or lacks a word or part of speech.
- **Path:**
  1. **Script** skips the line and lists the first 10 with line numbers in the summary.
  2. **Script** stops without writing if more than 1% of lines are bad, and shows "Too many unreadable lines (n). Check the download."
- **Ends:** J1.5 or J2.3 within the limit. Otherwise the end of the task, with nothing changed.

### E3: No lexemes found

- **Branches from:** J1.3, J2.2. **When:** The language code has no [cleaning rules](#cleaning-rules), or the file holds no entries for it.
- **Path:**
  1. **Script** stops and shows "No lexicon for 'xx'. Supported: fr" or "No fr lexemes found in <file>".
- **Ends:** End of task. Nothing changed.

### E21: Identical publication

- **Branches from:** J2.2. **When:** The completed data and lookup indexes match the current timestamped publication.
- **Path:**
  1. **Script** reports “No content changes” and the retained version, even for a different source date.
- **Ends:** The manifest, source credit, data paths and contents stay untouched. There is nothing to deploy.

### E22: Publication cannot be verified or written

- **Branches from:** J1.4, J2.2. **When:** Validation, comparison or writing fails.
- **Path:**
  1. **Script** reports the failure and stops.
- **Ends:** No partial publication replaces the last good copy.

### E4: Coverage gaps

- **Branches from:** J1.5, J2.3. **When:** A sample CSV has headwords with no lexeme, or a lexeme disagrees with an annotation.
- **Path:**
  1. **Script** lists each one by row, for example "row 31 la Médina: not found" or "row 43 l'oasis: note says f., lexicon says m.".
- **Ends:** J1.6 or J2.4. Gaps are information and never block publishing. Phrases are counted as "not words", not as gaps.

### E5: Lexemes removed by an update

- **Branches from:** J2.4. **When:** An ID in the old version is missing from the new one.
- **Path:**
  1. **Script** lists each removed ID, plus any new ID with the same lemma, for example "fr:oasis:noun:m removed; fr:oasis:noun:f added".
- **Ends:** J2.5. Devices handle the removal as E14.

### E6: Notes not yet checked

- **Branches from:** J3.1. **When:** Some notes were added while offline, or their lexicon files cannot be fetched now.
- **Path:**
  1. **App** shows "23 notes can be linked · 12 not yet checked. Connect to the internet to check them."
- **Ends:** J3.1. Notes that are already checked can be linked. The rest are checked at the next online start.

### E7: Lexicon unavailable

- **Branches from:** J3.3, J4.3. **When:** A lexicon file returns an error, is invalid or the lexicon version changes during an import check.
- **Path:**
  1. **App** reports unexpected failures for diagnosis. In Link words it shows "Could not load the lexicon. **Retry**". In import it discards partial results, unticks the checkbox and shows "Could not check words. Import without linking, or try again." Ticking the box retries the entire check.
- **Ends:** J3.3 after a retry, or J4.1 with the checkbox unticked. Nothing is saved.

### E8: Link not saved

- **Branches from:** J3.5, J5.7, J5.10. **When:** Local storage rejects the write.
- **Path:**
  1. **App** keeps the note and the choice on screen and shows "Could not save the link. Try again."
- **Ends:** J3.4 or J5.6. Neither the link nor the lexeme is saved.

### E9: Link changed in another window

- **Branches from:** J3.5, J5.7, J5.10. **When:** Since the page loaded, another window linked, unlinked or declined the note, edited its target text or grammar, or deleted it.
- **Path:**
  1. **App** does not save and shows "This note or its link changed in another window", followed by the current state.
- **Ends:** J3.6 for the next note, or J5.1 showing the current state. Nothing is saved.

### E10: Undo

- **Branches from:** J3.5, and the decline in E11. **When:** Alex selects **Undo** before making the next decision.
- **Path:**
  1. **App** returns the note to how it was, shows it again, and announces "Undone".
- **Ends:** J3.3 for that note. The link and the undo are both events. The saved lexeme stays as reference data.

### E11: Stop suggesting links for this note

- **Branches from:** J3.4. **When:** Alex selects **Stop suggesting links for this note**.
- **Path:**
  1. **App** saves the decline, announces "Won't suggest a link for *l'oasis* again. **Undo**" and shows the next note.
- **Ends:** J3.6. The note leaves "can be linked". It can be reopened with **Find a word** on Edit note (J5.8).

### E20: Skip for now

- **Branches from:** J3.4. **When:** Alex selects **Skip for now**.
- **Path:**
  1. **App** counts the note as skipped for this visit and advances without saving a decision.
- **Ends:** J3.6 or J3.9 at the end of the list. The note remains eligible next time Alex opens Link words.

### E12: Import without linking

- **Branches from:** J4.1–J4.4. **When:** The device is offline before confirmation.
- **Path:**
  1. **App** discards any results, ignores late replies, makes no further requests, unticks and disables the checkbox and shows "Linking needs a connection. You can link words later from the Library."
- **Ends:** [Ordinary import](../note-importing/behaviour.md#journey-j1-import-notes) at J1.5. Nothing is saved until confirmation. Notes imported offline are checked at the next online start. Reconnecting enables the checkbox without selecting it.

### E13: Target text edited after linking

- **Branches from:** J5.1. **When:** The cleaned target text no longer matches the linked lemma, for example "le droit" edited to "la loi".
- **Path:**
  1. **App** keeps the link and shows "Linked to *droit*. This no longer matches the target text." with **Change** and **Unlink**. The note is listed in Link words under "Check links".
- **Ends:** J5.2 or J5.1. The link is unchanged until Alex chooses.

### E14: Linked lexeme no longer in the lexicon

- **Branches from:** J6.2. **When:** A lexicon update removes the ID of a saved lexeme.
- **Path:**
  1. **App** keeps the saved copy and marks it. Edit note shows "Linked to *oasis*: noun, masculine. No longer in the lexicon." If there is a match with the same lemma it adds "The lexicon now has *oasis*: noun, feminine. **Change link**". The note is listed in Link words under "Check links".
- **Ends:** J5.1. The link and saved copy stay until Alex chooses.

### E15: Lexicon update deferred

- **Branches from:** J6.1–J6.2. **When:** The device is offline, or a manifest or file cannot be fetched.
- **Path:**
  1. **App** keeps every saved lexeme and its version. Data shows "French: 2026-10-01. Could not check for updates." with **Check now**.
- **Ends:** J6.1 at the next online start, or after **Check now**. Lexemes already refreshed keep their new version. The final counts include changes saved on earlier attempts for the same language and version. A different version starts its own counts.

### E16: Linked word not found

- **Branches from:** J7.3. **When:** A linked note has no saved copy, because the backup predates linking or was made by an older version, and the lexicon no longer has the ID.
- **Path:**
  1. **App** shows the lexeme ID on Edit note, "Linked to fr:oasis:noun:m. Word not found in the lexicon.", with **Change** and **Unlink**. The note is listed under "Check links".
- **Ends:** J5.1. The link is unchanged.

### E17: No lexicon for the language

- **Branches from:** J3.1, J4.1. **When:** No lexicon has been published for the deck's target language, for example Spanish.
- **Path:**
  1. **App** shows no linking prompt in the Library, no checkbox in the import preview and no "Word" section on Edit note.
- **Ends:** The Library or import, unchanged.

### E18: Only flagged links remain

- **Branches from:** J3.1. **When:** No notes can be linked and at least one link needs checking.
- **Path:**
  1. **App** shows **Check links** above the Library list.
  2. **Alex** selects **Check links**.
  3. **App** opens Link words directly at the flagged notes and shows why each needs checking.
  4. **Alex** opens a note.
- **Ends:** J5.1. No links or notes have changed.

### E19: Import without opting in or discard a check

- **Branches from:** J4.1–J4.4. **When:** The person leaves the box unticked, unticks it during or after checking, or changes the file, delimiter or either language.
- **Path:**
  1. **App** clears the counts and proposed links, ignores late results and errors, and leaves linking unticked. An unchanged preview permits ordinary import immediately.
  2. **App** requires a fresh opt-in for each recalculated preview, including after a deck language conflict.
- **Ends:** The [import preview](../note-importing/behaviour.md#import-preview) or file picker. Nothing is saved. Leaving the page also discards the check.

## Reference

### Import counts

Count each note due to be added once, even for the same word with different meanings. Exclude duplicate notes, problem rows and ignored rows before lookup. Skip entries the cleaning rules reject as words without fetching files for them. Count all candidates before ranking by hints. Only a single candidate consistent with the gender and part-of-speech hints qualifies. Count a conflicting single candidate separately as "1 needs confirmation" or "N need confirmation". Import the note unlinked and offer the candidate in the Library. The annotation or lexicon may be incomplete, so the person decides. Multiple candidates always count as several matches.

The sample's 57 matches in J1 include the 13 with several candidates. The preview separates those from the 44 single matches. The 3 unsuccessful lookups and 11 skipped entries are distinct. All 71 notes are imported.


### Published files

Each language has its own sequence of versions. A source date identifies the input. The publication version identifies the files that devices can fetch. A change to the extracted content or lookup indexes requires a newer version even for the same dump. Two builds with different content always advance the version, including when the clock repeats or goes backwards.

Date-only publications move to a fresh URL on the first successful rebuild, even for identical content. Devices may hold different bytes under that date. On startup and **Check now**, the app uses the publication version to refresh older saved lexemes and checks. It shows the source date separately for timestamped publications. Legacy files, offline copies and backups remain readable.

| File | Contents |
| --- | --- |
| `public/lexicon/<lang>/manifest.json` | Language, publication version, source date, content hash, source and licence, counts, indexes and file sizes |
| `public/lexicon/<lang>/<version>/<key>.json` | Every lexeme whose cleaned lemma starts with `<key>`, as a JSON array of complete lexemes sorted by ID |

- **File key:** the first two letters of the lemma, in lower case without accents. *Écrire* is in `ec.json`, and *oasis* in `oa.json`.
- **Large files:** any file over 300 kB is split by a third letter (`re-a.json`, `re-b.json` and so on), and the manifest records the split.
- **Size:** French lexicon `2026-10-01` has 650 files, 19.2 MB in all and 2.2 MB compressed. The median file is 4.7 kB. *oa.json* is 156 bytes compressed, and the largest, *de-s.json*, is 39 kB compressed.
- **Fetching:** files are fetched only when a note needs them, and are kept in the browser's cache. A second *oa…* word fetches nothing.

### Lexemes

| Part of speech | ID | Fields kept |
| --- | --- | --- |
| Noun | `fr:livre:noun:f` (language, lemma, part of speech, gender) | Gender (masculine, feminine or both) and plurals |
| Verb | `fr:produire:verb` | Simple tenses in every mood, present and past participles, auxiliary (*être* or *avoir*), reflexive, reflexive-only, irregular |
| Adjective | `fr:marocain:adj` | Feminine and plural forms, and irregular comparative and superlative (*bon*: *meilleur*, *le meilleur*) |

- **IDs survive updates.** An ID depends only on these values, so it stays the same as long as Wiktionary keeps the word's lemma, part of speech and gender.
- **Merged entries.** Two Wiktionary entries with the same ID become one lexeme with every form from both.
- **Several forms per feature are allowed,** such as two plurals.
- **Compound tenses are left out.** [Language packs](../generating-inflected-forms/behaviour.md) build them from the auxiliary and the participle.
- **Also left out:** proper nouns, phrases and other parts of speech.
- **A reflexive verb is one lexeme.** Distinguish required reflexive use from a verb that also has a plain use. A French reflexive-only verb such as *se fier* keeps its recorded pronouns (*me fie*, *nous fions*). For a verb with both uses, keep the plain forms (*cherche*) and build the reflexive forms for practice.
- **German reflexive pronouns** depend on case. Keep evidence of plain use and, for reflexive-only verbs, the pronoun case where the source establishes it. Keep the grammatical information without storing example sentences. See [German selections](../generating-inflected-forms/behaviour.md#r5--german-selections).
- **A past participle that Wiktionary lists as its own verb,** such as *dit* or *accusé*, is left out. It belongs to its verb (*dire*, *accuser*).

### Cleaning rules

Before matching, the target text is cleaned. The rules for each language are part of that language's data. French:

| Target text | Cleaned | Hints |
| --- | --- | --- |
| `l'oasis (f.)` | oasis | feminine |
| `la livre` | livre | feminine |
| `marocain/marocaine (adj.)` | marocain | adjective |
| `produire qc` | produire | verb |
| `se perdre (dans qc)` | perdre | verb, reflexive |
| `l'artisan (m.) / l'artisane (f.)` | artisan | noun, masculine |
| `ne ... pas ... pour autant` | (none) | not a word |

- Leading articles are removed: *le*, *la*, *l'*, *les*, *un*, *une*, *des*.
- *se* and *s'* are removed and mark a reflexive verb.
- For lookup only, ignore parenthetical text and apply the [note grammar](../note-editing/behaviour.md#note-grammar-bug-05-114) before article hints.
- *qn*, *qc* and *qn/qc* mark a verb.
- For *a/b*, the first word is used.
- Anything still containing a space or `...` is not a word and is never looked up. When an edit turns a word into a phrase, the next successful check discards its old candidates.
- Match lemmas ignoring case and accents. For a plural, also match recorded noun and adjective plurals. Include a lexeme once even when both match. Never guess a singular. A linked plural remains a match.
- Rank exact accents on the matching lemma or inflected form first, ignoring case and equivalent Unicode spellings. Then prefer compatible part of speech and gender. For a plural, prefer evidence of that plural among otherwise equal candidates. Break ties by lexeme ID. Preselect the first candidate and keep every alternative. Ranking cannot turn several candidates into an automatic link.

### Background checks during Link words

When checking finishes, an empty or completed list shows newly matched notes and focuses **Link**. An active choice stays selected and keeps focus. New matches wait until the current list ends. Skipped notes stay skipped for this visit, and the last decision remains available to undo.

### Link states

| State | Shown on Edit note | Listed in Link words |
| --- | --- | --- |
| Not checked | Nothing | Counted as "not yet checked" |
| No match | "No match in the French lexicon 2026-10-01" | No |
| Can be linked | "Link to a word?" with the choices | Yes |
| Linked | "Linked to …", plus "linked on import" where it applies | Under "Check links" when it no longer matches, is not in the lexicon, or is not found |
| Declined | "Not linked. Suggestions are off for this note." with **Find a word** | No |

Linked, declined and unlinked are the person's decisions. They are events, so they sync and go in backups. Checks and saved lexemes are kept on the device only, and are recalculated or fetched again after a lexicon update or text edit.

### Coverage check

For each row of a sample CSV, the coverage check cleans `fr` and looks it up. The summary counts both single and several matches as found. Each row has one classification among single match, several matches, not a word, not found, or a disagreement, which means the note's gender or part-of-speech hint conflicts with every match. Hints never reduce the count: *la livre* has several matches, like the choices J3 offers, and would not be linked automatically by J4. It reports by row number, with the header as row 1.

### Backup and restore

- **Backups hold the link events and every saved lexeme.** A restore adds saved lexemes that this device lacks, or holds in an older version.
- **Purging local data removes saved lexemes and checks too.**

## Decisions

- **Fetch files on demand, not the whole lexicon.** What a person downloads grows with their vocabulary, not the language. Precaching 19 MB (2.2 MB compressed) per language would slow every install.
- **Two-letter files.** They're readable by name and easy to inspect in a pull request. Their uneven sizes are limited by splitting large files.
- **Links are events. Saved lexemes and checks are not.** Links are the person's decisions. Lexemes are published reference data, and checks can be recalculated.
- **Saved lexemes go in backups anyway.** Without them, a restore after a lexicon update could leave a link with no grammar data (E16). The cost is 1–2 kB per linked note.
- **Never unlink automatically.** A removed or changed lexeme is flagged under "Check links". The person decides.
- **Undo, Unlink and Find a word everywhere.** A mispress never permanently fixes or blocks a link.
- **Auto-link at import is opt-in and only for single matches.** Ticking the box is the confirmation. Several matches and contradictory hints always need a choice. Auto-linked notes are marked "linked on import" so they can be checked.
- **The lexicon holds grammar, not meanings.** Meanings come from notes.
- **Lexicon version, not lexeme history.** Nobody edits lexemes on a device. The version is only how a device knows its saved copies are older than the published lexicon.
- **Updating the lexicon is a manual maintainer task.** The 2.9 GB download should not run in CI. The output is committed.
- **Deferred:** other sources such as Lefff or Morphalou. Revisit if coverage is poor.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | Run on a fixture extract containing French, German and English entries, inflected-form entries and phrases. Only French single-word nouns, verbs and adjectives are published, with the expected IDs, genders and forms. Summary counts match, and two runs give byte-identical output. |
| 2 | J1 | The coverage report for the sample CSV classifies all 71 rows, with row numbers. |
| 3 | J2 | An update that adds, removes and changes one lexeme reports exactly those. Unchanged lexemes are byte-identical, and the old version folder is gone. |
| 3a | J2, E21 | Identical output preserves the publication. Same-size spelling changes and index-only changes each advance it. |
| 3b | J1, J2, E22 | Failed validation or writing leaves the last publication intact. |
| 3c | J2, J6, J7 | A date-only publication transitions once. Refresh and restore keep the newest saved copy, even with cached older files. |
| 4 | J3 | *l'oasis (f.)* offers one choice. *la livre* offers two, with the feminine one preselected. Link saves one event and one saved lexeme. The count drops by one. |
| 5 | J3, E20 | A skipped note returns on the next visit. Keyboard only: Link, Skip for now, Stop suggesting links for this note and Undo all work, and focus moves to the next note's **Link**. |
| 6 | J4 | With the box ticked: 44 links and saved lexemes commit with 71 notes. The 13 ambiguous notes appear in the Library. Unticked: no links. A failed save leaves neither notes nor links. |
| 7 | J5 | Change, Unlink and Find a word each write one event. Cards and schedules are unchanged. |
| 8 | J6 | After a lexicon update, saved lexemes carry the new version, changed counts are shown, and previously unmatched notes are re-checked. |
| 9 | J7 | Restore the backup on an empty device while offline. Every link shows from its saved copy. |
| 10 | E1–E3 | A failed download, a truncated gzip, too many bad lines and an unknown language each leave `public/lexicon/` unchanged. |
| 11 | E4, E5 | Missing headwords and removed IDs are listed with row numbers or IDs. Phrases are counted as "not words". |
| 12 | E6, E12 | Offline: the Library shows "not yet checked", and the import checkbox is disabled. Already checked notes can be linked offline. Import fetches nothing and creates no links. |
| 13 | E7 | A 500 response or malformed file is reported once. Retry works, and nothing is saved. |
| 14 | E8, E9 | A failing write, or a link changed in another window, saves nothing and keeps or refreshes the shown state. |
| 15 | E10, E11 | Undo after Link and after Stop suggesting links for this note restores the previous state. A declined note is not offered again until Find a word. |
| 16 | E13, E14, E16 | Each case keeps the link, shows the message and lists the note under "Check links". |
| 17 | E15 | A refresh that fails part-way keeps old versions where not refreshed and finishes at the next online start. Retrying through **Check now** or reopening includes earlier changes once, even when the remaining words are unchanged. |
| 18 | E17 | A Spanish deck shows no linking anywhere. |
| 19 | E18 | With zero suggestions and a removed lexeme, Check links opens the flagged list from the Library. The note opens in Edit note with its link intact. |
| 20 | J3 with E6 | Reopen Link words during checking. Matches appear without navigating away. Completing a check during a choice preserves that choice, and finishing the list reveals new matches without repeating skipped notes. |
| 21 | E19 | Untick during lookup, then tick again. A late success or failure from the first check cannot change the second. Unticking after completion removes all proposed links. |
| 22 | J4 with E12 | Disconnect during or after checking. The linking counts clear, ordinary import remains available and reconnecting does not restart lookup. |
| 23 | J4 | A single candidate contradicting gender or part of speech needs confirmation. No link is written. Its candidate is available offline in the Library. |
| 24 | J3, J4, J5 | *les Touaregs* and *les Berbères* each offer the noun before the adjective. Neither links automatically. A recorded irregular plural remains linked after reopening. |
| 25 | J3 | *café* ranks *café* before *cafe* even with a conflicting gender hint. Both remain available. |

## Open questions

1. **Base-language side.** Linking *die Oase* to the German lexeme would let cards show *die Oasen*. Proposed: link the target side only in this spec, but include the side in the link event so the base side can be added without migrating data.
2. **Proper nouns.** *le Maroc* has a gender worth drilling. Proposed: leave proper nouns out for now.
3. **Attribution.** Wiktionary is CC BY-SA. Proposed: record it in each manifest and in `data-src/README.md`, and show it on Data under "Lexicons".
