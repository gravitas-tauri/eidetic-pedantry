# Choosing deck languages

Status: planned. Issue [FD-23 #97](https://github.com/gravitas-tauri/eidetic-pedantry/issues/97). See the [implementation](implementation.md).

## Purpose

A French speaker learning German wants to enter meanings in French and practise both directions. Each deck supplies the two languages for its notes and cards. This covers the language choices for [deck creation](https://github.com/gravitas-tauri/eidetic-pedantry/issues/34) and how to read an existing card. It excludes general deck management, non-language decks, linking translations across notes, translating the interface, generating cards or forms and importing or recovering earlier notes.

## Where it fits

The learner starts in the Library, creates the default deck with the first [note](../note-editing/behaviour.md) and can return to the Library or open Study. Either direction can occur independently in a [session](../study-session/behaviour.md).

```mermaid
flowchart TD
  J1s1["J1.1 Library · + Add"] --> J1s2["J1.2 Load languages"] --> J1s3["J1.3 Choose pair"] --> J1s5["J1.5 Save"] --> J1s6["J1.6 Saved."]
  J1s6 -->|Study with recognition| J2s1["J2.1 German → French"] --> J2s3["J2.3 Reveal French"]
  J3s1["J3.1 French → German"] --> J3s3["J3.3 Reveal German"]
  J1s2 -->|read fails| E1["E1 Retry"]
  J1s5 -->|missing or equal| E2["E2 Correct pair"]
  J1s6 -->|another window creates deck| E3["E3 Check pair"]
  J1s6 -->|write fails| E4["E4 Retry save"]
  J1s5 -->|repeat save| E5["E5 One save"]
  J1s3 -->|leave before save| E6["E6 Leave app"]
  J2s1 -->|missing pair| E7["E7 Stop review"]
  J3s1 -->|missing pair| E7
  J2s3 -->|leave ungraded| E8["E8 Leave app"]
  J3s3 -->|leave ungraded| E8
```

## Journey J1 — Save a first German word with a French meaning

**Who and when.** A learner has 0 decks and 0 notes.

**Start.** Library.

1. **Person** selects “+ Add”.
2. **App** checks the default deck, finds none and shows empty “Target language” and “Base language” choices from the [language list](#reference).
3. **Person** chooses “German” and “French” respectively.
4. **App** labels the fields “Target text (German)” and “Meaning (French)”.
5. **Person** enters “der Lehrer” and “le professeur” and selects “Save”.
6. **App** checks the pair and saves the default deck, its note and one recognition card together. It shows “Saved.”, clears the text fields and keeps the language labels fixed for the next note.

**End.** Add note stays open. The Library has 1 note with 1 card.

**Paths that leave this journey.** E1 (J1.2), E2 and E5 (J1.5), E3 and E4 (J1.6), E6 (J1.2–J1.5).

## Journey J2 — Recognise a German word

**Who and when.** The learner has 1 recognition card due from J1.

**Start.** Study, at the next question.

1. **App** reads the card, note and deck and shows “German → French” and “der Lehrer”.
2. **Person** selects “Reveal answer”.
3. **App** shows “le professeur”.

**End.** Study awaits a grade. Revealing writes nothing.

**Paths that leave this journey.** E7 (J2.1), E8 (J2.1–J2.3).

## Journey J3 — Recall the German word from French

**Who and when.** The learner has 1 production card for the same note, supplied by [card generation](https://github.com/gravitas-tauri/eidetic-pedantry/issues/41).

**Start.** Study, at the next question.

1. **App** reads the card, note and deck and shows “French → German” and “le professeur”.
2. **Person** selects “Reveal answer”.
3. **App** shows “der Lehrer”.

**End.** Study awaits a grade. Both cards retain their independent schedules.

**Paths that leave this journey.** E7 (J3.1), E8 (J3.1–J3.3).

## Exception paths

### E1 — Deck lookup fails

- **Branches from:** J1.2. **When:** The app cannot read local decks.
- **Path:**
  1. **App** blocks saving and shows “Could not load deck. Retry”.
  2. **Person** selects “Retry”.
- **Ends:** J1.2 with nothing written.

### E2 — Incomplete or identical languages

- **Branches from:** J1.5. **When:** Either choice is empty or both refer to the same language.
- **Path:**
  1. **App** keeps the draft, focuses the first missing choice or the duplicate base choice and shows “Choose two different languages.”
- **Ends:** J1.3 with nothing saved.

### E3 — Another window creates the deck

- **Branches from:** J1.6. **When:** Another window has saved German and English before this German and French draft commits.
- **Path:**
  1. **App** retains the text, fixes the labels to the saved pair and shows “This deck uses German and English. Check your entries before saving.”
  2. **Person** checks the target text and replaces “le professeur” with “the teacher”.
- **Ends:** J1.5 for explicit save into the existing deck. Only the other window’s data is stored.

### E4 — Save fails

- **Branches from:** J1.6. **When:** Local storage rejects the save.
- **Path:**
  1. **App** retains both choices and all text and shows “Could not save note. Try again.”
- **Ends:** J1.5 with no partial deck, note or card.

### E5 — Repeated submission

- **Branches from:** J1.5. **When:** The person activates Save twice during one save.
- **Path:**
  1. **App** ignores the second activation.
- **Ends:** J1.6 with only the first request pending and no extra write.

### E6 — Abandon the draft

- **Branches from:** J1.2–J1.5. **When:** The learner leaves before submitting.
- **Path:**
  1. **Person** closes the app without saving.
- **Ends:** Outside the app. No deck, note or card is created.

### E7 — Unusable deck languages

- **Branches from:** J2.1, J3.1. **When:** The note or its deck cannot be read or the pair is invalid.
- **Path:**
  1. **App** withholds the question and grading controls and shows “Could not load card languages. Return to Study”.
  2. **Person** selects “Return to Study”.
- **Ends:** Study setup. No guessed language, review or schedule change.

### E8 — Leave before grading

- **Branches from:** J2.1–J2.3, J3.1–J3.3. **When:** The learner leaves the question ungraded.
- **Path:**
  1. **Person** closes the app.
- **Ends:** Outside the app. No review is saved for this card.

## Reference

| Rule | Behaviour |
| --- | --- |
| Language list | Both choices offer English, French, German, Italian and Spanish locally. Neither has a default. Only two distinct listed languages form a valid pair. |
| Ownership | Each note belongs to one deck. Every card uses that note’s deck, even in a filtered session spanning several decks. The pair is fixed from the first saved note, including after deletion of the last note. |
| Content | Add, edit and Library use target text and meaning in that order. Both require nonblank text. The learner checks the language of the text. The app neither detects nor translates it. |
| Direction | Recognition shows target text then meaning. Production shows meaning then target text. Direction labels name the prompt language first. English appears as a language only for a pair containing English. |
| Grammar | Only the target language pack determines grammar, including articles, gender and inflections. Ordinary review needs neither pack. A base language pack may eventually supply forms for display only. |
| Local use | All three journeys work offline once installed. A matching pair saved concurrently reuses the deck without overwriting it. |

## Decisions

The note’s deck gives each answer a stable interpretation. A filtered session can combine different pairs without copying notes or changing the question. Reversing a question swaps the displayed sides and leaves grammar tied to the language being learned.

## Acceptance scenarios

| # | Path | Expected |
| --- | --- | --- |
| 1 | J1 | Offline, reopen after saving. One German–French deck owns one note and one recognition card. Add and edit show the saved languages. |
| 2 | J2 | Only “der Lehrer” appears before reveal, then “le professeur”. No review yet. |
| 3 | J3 | “French → German” prompts with “le professeur”, hides “der Lehrer” until reveal and leaves recognition untouched. |
| 4 | E1 | A failed lookup offers retry and cannot create a second deck. |
| 5 | E2 | Try each blank choice and German twice. Focus identifies the problem and storage stays empty. |
| 6 | E3 | German–English wins. French text stays editable and unsaved until checked and resubmitted. |
| 7 | E4 | Reject the last write. Nothing persists. Retry saves exactly one complete set. |
| 8 | E5 | Double activation produces one note and one card. |
| 9 | E6 | Close after choosing French. Reopen with neither choice saved. |
| 10 | E7 | A missing deck or equal pair blocks either direction without recording a grade. |
| 11 | E8 | Close before or after reveal. Both schedules stay unchanged. |
| 12 | J1 with J1 | Two windows save different notes with the same pair. One deck owns both. Deleting both keeps the pair fixed. |
| 13 | J2 with J3 | In one queue, German–French recognition followed by German–English production prompts in German then English. Both use German grammar. |

## Open questions

1. Which languages are selectable? Proposed answer is the four capture languages plus English in either role. This permits French meanings without assuming English or requiring packs.
2. Can a pair change? Proposed answer is free selection before the first note and a permanent lock thereafter. Deletion leaves history referring to the original pair. Editing an empty deck belongs to #34.
3. Can [generated cards](https://github.com/gravitas-tauri/eidetic-pedantry/issues/41) belong elsewhere? Proposed answer is one owning deck per note, inherited by every card. Use tags or [filtered sessions](https://github.com/gravitas-tauri/eidetic-pedantry/issues/53) for other groupings.
4. What names distinguish note content from card sides? Proposed answer is “Target text” and “Meaning”. “Phrase” already means several words in the [glossary](../../glossary.md).
