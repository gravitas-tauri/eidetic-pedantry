import { createRouter, createWebHashHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import LinkWordsRoute from './LinkWordsRoute'
import DeckRoute from './DeckRoute'
import NoteAddRoute from './NoteAddRoute'
import NoteEditRoute from './NoteEditRoute'
import NoteListRoute from './NoteListRoute'
import SettingsPage from './SettingsPage.vue'
import StatsRoute from './StatsRoute'
import StudyPage from './StudyPage.vue'
import NoteImportRoute from './NoteImportRoute'

/** One of the app's three main parts, each with a tab. */
export type Area = 'study' | 'library' | 'data'

declare module 'vue-router' {
  interface RouteMeta {
    area?: Area
    /** The page's main heading, shown in the header. */
    title?: string
    /** Name of the page the back button returns to. Area pages have none. */
    back?: string
    /** Leaves the tabs out, so a form is left through Cancel or Save. */
    hideTabs?: boolean
    dialog?: 'theme' | 'session-defaults' | 'backup' | 'restore' | 'purge' | 'sync'
  }
}

export const areas: readonly { area: Area, label: string, to: string }[] = [
  { area: 'study', label: 'Study', to: 'study' },
  { area: 'library', label: 'Library', to: 'library' },
  { area: 'data', label: 'Settings', to: 'data' },
]

export const routes: RouteRecordRaw[] = [
  { path: '/', name: 'study', component: StudyPage, meta: { area: 'study', title: 'Study' } },
  { path: '/study/decks', name: 'study-decks', component: StudyPage, meta: { area: 'study', title: 'Select a deck', back: 'study' } },
  { path: '/study/filters', name: 'study-filters', component: StudyPage, meta: { area: 'study', title: 'Saved filters', back: 'study' } },
  { path: '/study/objective', name: 'study-objective', component: StudyPage, meta: { area: 'study', title: 'New learning objective', back: 'study' } },
  { path: '/study/suspended', name: 'study-suspended', component: StudyPage, meta: { area: 'study', title: 'Suspended cards', back: 'study' } },
  { path: '/study/stats', name: 'stats', component: StatsRoute, meta: { area: 'study', title: 'Stats', back: 'study' } },
  { path: '/library', name: 'library', component: NoteListRoute, meta: { area: 'library', title: 'Library' } },
  { path: '/library/decks', name: 'decks', component: DeckRoute, meta: { area: 'library', title: 'Decks', back: 'library' } },
  { path: '/library/decks/:deckId', name: 'deck', component: DeckRoute, meta: { area: 'library', title: 'Deck', back: 'decks' } },
  { path: '/library/link-words', name: 'link-words', component: LinkWordsRoute, meta: { area: 'library', title: 'Review grammar', back: 'library' } },
  { path: '/library/add', name: 'note-add', component: NoteAddRoute, meta: { area: 'library', title: 'Add note', back: 'library', hideTabs: true } },
  { path: '/library/notes/:noteId/edit', name: 'note-edit', component: NoteEditRoute, meta: { area: 'library', title: 'Edit note', back: 'library', hideTabs: true } },
  { path: '/data', name: 'data', component: SettingsPage, meta: { area: 'data', title: 'Settings' } },
  { path: '/data/settings', redirect: { name: 'data' } },
  { path: '/data/import', name: 'note-import', component: NoteImportRoute, meta: { area: 'library', title: 'Import notes', back: 'library' } },
  ...(['theme', 'session-defaults', 'backup', 'restore', 'purge', 'sync'] as const).map(dialog => ({
    path: `/data/${dialog}`, name: dialog, component: SettingsPage,
    meta: { area: 'data', title: 'Settings', dialog } as const,
  })),
  // Earlier addresses, kept for bookmarks and installed apps. DeckRoute handles the one that is also a deck's.
  { path: '/library/:noteId/edit', redirect: to => ({ name: 'note-edit', params: { noteId: to.params.noteId } }) },
  { path: '/notes', redirect: { name: 'library' } },
  { path: '/notes/import', redirect: { name: 'note-import' } },
  { path: '/notes/:noteId/edit', redirect: to => ({ name: 'note-edit', params: { noteId: to.params.noteId } }) },
  { path: '/backup', redirect: { name: 'backup' } },
  { path: '/restore', redirect: { name: 'restore' } },
  { path: '/purge', redirect: { name: 'purge' } },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

export const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes,
})
