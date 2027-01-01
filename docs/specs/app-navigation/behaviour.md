# Getting around the app

Status: current. [Implementation](implementation.md).

## Purpose

I can study, look after my [**notes**](../../glossary.md#note) and manage my data offline. The [IDLE guidelines](../../idle-design-musings.md#navigation-and-actions) cover shared controls, layout and feedback. The [prototype](../../design/idle/README.md) shows how the pages fit together.

## Study

The app opens on Study. Here I can

- repeat my last selection, with its name, exercises and current question count
- select a [**deck**](../../glossary.md#deck) or a [**saved filter**](../../glossary.md#saved-filter) to start immediately
- build a [**learning objective**](../../glossary.md#learning-objective) and preview questions
- check [stats](../viewing-stats/behaviour.md) or resume suspended [**cards**](../../glossary.md#card).

During [study](../study-session/behaviour.md) I see my position, for example “Card 1 of 20”. Done takes me from the summary to Study.

## Library

On the [**Library**](../../glossary.md#library) page I can

- choose **+ Add notes**, then [Add a note](../note-editing/behaviour.md) or [Import notes](../note-importing/behaviour.md)
- see how many **decks** I have and open [Decks](../managing-decks/behaviour.md)
- see how many words need a decision and open [Review grammar](../linking-notes-to-lexemes/behaviour.md)
- search all **notes** and open one to edit it.

From a **deck** I get the same [Add notes choices](../../idle-design-musings.md#adding-notes) with that destination selected. Cancel closes the choices where I opened them.

## Settings

On Settings I can

- open separate dialogs to [change appearance and study defaults](../changing-settings/behaviour.md)
- open a dialog to [back up data](../backup-data/behaviour.md), [restore a backup](../restore-backup/behaviour.md) or [purge local data](../purge-local-data/behaviour.md)
- check [lexicon updates](../linking-notes-to-lexemes/behaviour.md#dictionary-updates) and see version, source date and attribution for supported languages
- see the app version and build under About.

## Going back

- Study, Library and Settings are tabs. The current one stays marked on its sub-pages. The [editor and session guidelines](../../idle-design-musings.md#forms-and-page-layout) cover when tabs are hidden. Tabs return on the summary.
- Back from a deck goes to Decks. Back from Decks or Review grammar goes to Library. Study lists, objectives and Stats return to Study.
- Add note and Import notes return to the page I started from. Edit note returns to the starting deck, Library or my current study question.
- A direct link uses the same parent. Without a starting deck or study question, adding, importing and editing return to Library.
- Dialogs keep focus inside. While a write is pending I cannot dismiss the dialog. Otherwise Cancel or Escape returns focus to the opener without committing a change.
- Opening an Add note address for a different starting **deck** opens a fresh form with that **deck** selected. Cancel and Save return to it. The same applies after an address for a missing **deck**.
- Leaving an unsaved note draft asks “Discard your unsaved note?” or “Discard your unsaved changes?”. Staying preserves my entries.
- Changing the starting **deck** on Add note asks the same question. Staying also keeps the selected and starting **decks**.
- During a save, deletion, import, restore or purge, in-app navigation and browser Back are blocked. During removal and on a [storage error](../local-storage/behaviour.md) there are no tabs.

## Bookmarks

Existing addresses still open the corresponding destination. Data operations open over Settings. Import opens in Library.

| Page | Address | Earlier address that opens it |
| --- | --- | --- |
| Study | `#/` | – |
| Stats | `#/study/stats` | – |
| Select a deck | `#/study/decks` | – |
| Saved filters | `#/study/filters` | – |
| New learning objective | `#/study/objective` | – |
| Suspended cards | `#/study/suspended` | – |
| Library | `#/library` | `#/notes` |
| [Decks](../managing-decks/behaviour.md) | `#/library/decks` | – |
| A deck | `#/library/decks/<deck>` | – |
| Add note | `#/library/add`, or `#/library/add?fromDeck=<deck>` to start from a **deck** | – |
| Review grammar | `#/library/link-words` | – |
| Edit note | `#/library/notes/<note>/edit` | `#/library/<note>/edit`, `#/notes/<note>/edit` |
| Settings | `#/data` | `#/data/settings` |
| Theme | `#/data/theme` | |
| Session defaults | `#/data/session-defaults` | |
| Import notes | `#/data/import` | `#/notes/import` |
| Back up data | `#/data/backup` | `#/backup` |
| Restore backup | `#/data/restore` | `#/restore` |
| Purge local data | `#/data/purge` | `#/purge` |

The earlier address `#/library/decks/edit` can mean the **note** with the ID `decks` or the **deck** with the ID `edit`. It opens the **deck** if there is one, otherwise the **note**.

An unrecognised address opens Study. An address for a missing deck says so and offers a return to Decks.

## Decisions

I can open a destination independently. Starting a session can create **cards**, so it uses a button even when it also changes the screen. A dialog depends on the page beneath it and returns focus there when closed.

Predictable parents let me return even after a reload. Keeping old addresses protects installed shortcuts and bookmarks.

Edit note and deck addresses have separate forms, so restored **notes** and **decks** stay distinct whatever their IDs. Where an earlier Edit note address is also a deck address, the **deck** takes precedence because that is its only address.

## Acceptance examples

- Open a deck, choose Add a note and cancel. The same deck is still open.
- Open the Add note address for Travel, then the one for Default in the same tab. Default is selected and Cancel opens Default.
- Open the Add note address for a missing **deck**, then the one for Travel. The form opens with Travel selected.
- Enter a draft from Travel, then open the Add note address for Default. Choosing to stay keeps the draft, and Cancel still returns to Travel. During a save the address change is blocked.
- From Library, open Settings and use several dialogs. After closing them, one browser Back returns to Library.
- From Settings, finish purging and open Study or Import notes. Browser Back returns to Settings without asking me to purge again.
- From Settings, finish restoring and open Library. Browser Back returns to Settings without reopening the file picker.
- If a preference dialog cannot load or reload, I return to Settings with focus on **Try again**. I can still use the data tools.
- Restore a **note** with the ID `decks` and a **deck** with the ID `edit`. Bookmark each page, then open and reload both bookmarks. Each opens its own record. The records and review history stay unchanged.
- Open `#/library/decks/edit` with that **note** but no such **deck**. Edit note opens for the **note**. Without either, I see that the **deck** is unavailable.
- Open Restore backup from a bookmark and close it. Settings is current.
- Open the Study deck list and use browser Back. Study is current.
- Navigate by keyboard. Focus moves to the destination heading or the current study card. Back names its destination.
- At 390 and 1024 pixels wide I can reach each tab and action without scrolling sideways.
