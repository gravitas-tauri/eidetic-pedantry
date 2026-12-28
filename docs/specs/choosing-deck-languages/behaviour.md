# Choosing deck languages

Status: planned. [Implementation](implementation.md).

## Purpose

I can study German with French meanings. My [**deck**](../../glossary.md#deck) supplies both languages.

## Save my first word

- In Library I choose **+ Add notes → Add a note**. I can select an existing deck or set up Default if needed.
- I choose German as the target and French as the base. I enter *der Lehrer* and *le professeur* and save.
- I return to my list. Creating Default, the note and both directions succeeds together, even offline.
- Missing or identical languages keep my draft and focus the missing or duplicate choice. A failed read blocks saving until I retry.
- If another window sets German → English first, I see the saved pair and can correct my French text before resubmitting. A matching pair reuses the deck.
- A failed save keeps the draft for retry. Cancelling leaves no partial deck.

## Practise both directions

- In Study I select my deck. I see *der Lehrer* and reveal *le professeur* for recognition. Production asks the reverse.
- I can flip back without grading. Each direction keeps its own schedule.
- If the deck or pair is unusable, I see “Could not load card languages” and can return to Study without grading.

## Reference

| Rule | Behaviour |
| --- | --- |
| Language list | Both choices offer English, French, German, Italian and Spanish locally. Neither has a default. Only two distinct listed languages form a valid pair. |
| Ownership | Each note belongs to one deck. Every card uses that note’s deck, even in a filtered session spanning several decks. The pair is fixed at deck creation, including after deletion of the last note. |
| Content | Add, edit and Library use target text and meaning in that order. Both require nonblank text. The learner checks the language of the text. The app neither detects nor translates it. |
| Direction | Recognition shows target text then meaning. Production shows meaning then target text. English appears as a language only for a pair containing English. |
| Grammar | Only the target language pack determines grammar, including articles, gender and inflections. Ordinary review needs neither pack. A base language pack may eventually supply forms for display only. |
| Local use | Capture and study work offline once installed. A matching pair saved concurrently reuses the deck without overwriting it. |

## Decisions

The note’s deck gives each answer a stable interpretation. A filtered session can combine different pairs without copying notes or changing the question. Reversing a question swaps the displayed sides and leaves grammar tied to the language being learned.

Both roles offer the same five languages so English can also be studied. The permanent lock protects the interpretation of deleted notes in history. “Target text” covers single words as well as phrases.

## Acceptance examples

- Offline, reopen after saving. One German–French deck owns one note and its recognition and production cards. Add and edit show the saved languages.
- Only “der Lehrer” appears before reveal, then “le professeur”. No review yet.
- Production prompts with “le professeur”, hides “der Lehrer” until reveal and leaves recognition untouched.
- A failed lookup offers retry and cannot create a second deck.
- Try each blank choice and German twice. Focus identifies the problem and storage stays empty.
- German–English wins. French text stays editable and unsaved until checked and resubmitted.
- Reject the last write. Nothing persists. Retry saves exactly one complete set.
- Double activation produces one note and two cards.
- Close after choosing French. Reopen with neither choice saved.
- A missing deck or equal pair blocks either direction without recording a grade.
- Close before or after reveal. Both schedules stay unchanged.
- Two windows save different notes with the same pair. One deck owns both. Deleting both keeps the pair fixed.
- In one queue, German–French recognition followed by German–English production prompts in German then English. Both use German grammar.
