# Sample study history

`study-history-<date>.json` is a synthetic JSON backup for trying the app by hand. It holds every event type in versions 1 and 2, four months of reviews in a French and a German deck, settings history and saved lexemes. It contains no real study data.

## Restore it

Use **Data → Restore backup** in a private window or another empty browser profile. Restoring only adds data, so in your own app the sample notes would stay among your notes. **Purge local data** removes everything, not only the sample.

## Keep Stats meaningful

Retention covers the last 30 days and the forecast starts from today, so an old file shows little retention and many overdue cards. Write a fresh one, for today or for a date you give:

```sh
node --import ./scripts/resolve-ts.mjs scripts/sample-history.ts [YYYY-MM-DD]
```

This needs Node 22.18 or later. Delete the old file, then run `npm test -- tests/sample-history.test.ts`.

## What to look for

| Condition | Note | What it shows |
| --- | --- | --- |
| Changes a year ahead | “demain”, “le futur” | One card was last reviewed, and another added, by a clock a year ahead. Every other card can still be graded, and so can “le futur”. |
| Clock moved back | “une horloge” | Added at 12:00, graded at 11:06. |
| Places in history reversed | “le miroir” | Two devices' reviews apply by their actual time: Hard, then Good. |
| Reviews at the same moment | “un oncle”, “une tante” | Both count. |
| Undone review | “le lac”, “la mer” | “le lac” was graded again. “la mer” is a new card. |
| Deleted note | “île”, “école” | Not in the Library. Their reviews stay in history and out of Stats. |
| Corrected note | “le fleuve”, “la rivière” | The meaning was “rivr”. |
| Edited on two devices | “le bateau” | Shows the later edit, “boat, ship”. |
| Grammar | “un ami”, “une amie” | Recorded gender. |
| Lexeme links | “la maison”, “das Haus”, “das Buch” | Linked. The link was removed from “un orage” and “le vent”, and declined for “le fleuve” and “la rivière”. |
| Decks | “German” | Renamed twice. Two trial decks were deleted. |
| Settings | Theme | Two devices chose differently and Light was kept. |

Most of these notes say what they show in their context, on the back of the card.

The message about a clock earlier than a card's last review needs a clock change during a session, so no file can show it. Start a session, reveal a card, grade the same card in another window, then move the device clock back before grading it in the first.
