import { createRouter, createWebHashHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import LinkWordsRoute from './LinkWordsRoute'
import DeckRoute from './DeckRoute'
import BackupRoute from './BackupRoute'
import DataPage from './DataPage.vue'
import NoteAddPage from './NoteAddPage.vue'
import NoteEditRoute from './NoteEditRoute'
import NoteListRoute from './NoteListRoute'
import RestoreRoute from './RestoreRoute'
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
    /** The page's one header action, such as + Add. */
    action?: { label: string, to: string, icon: 'plus' }
    /** Leaves the tabs out, so a form is left through Cancel or Save. */
    hideTabs?: boolean
  }
}

export const areas: readonly { area: Area, label: string, to: string }[] = [
  { area: 'study', label: 'Study', to: 'study' },
  { area: 'library', label: 'Library', to: 'library' },
  { area: 'data', label: 'Data', to: 'data' },
]

export const routes: RouteRecordRaw[] = [
  { path: '/', name: 'study', component: StudyPage, meta: { area: 'study', title: 'Study' } },
  { path: '/study/stats', name: 'stats', component: StatsRoute, meta: { area: 'study', title: 'Stats', back: 'study' } },
  { path: '/library', name: 'library', component: NoteListRoute, meta: { area: 'library', title: 'Library', action: { label: 'Add', to: 'note-add', icon: 'plus' } } },
  { path: '/library/decks', name: 'decks', component: DeckRoute, meta: { area: 'library', title: 'Manage decks', back: 'library' } },
  { path: '/library/link-words', name: 'link-words', component: LinkWordsRoute, meta: { area: 'library', title: 'Link words', back: 'library' } },
  { path: '/library/add', name: 'note-add', component: NoteAddPage, meta: { area: 'library', title: 'Add note', back: 'library', hideTabs: true } },
  { path: '/library/:noteId/edit', name: 'note-edit', component: NoteEditRoute, meta: { area: 'library', title: 'Edit note', back: 'library', hideTabs: true } },
  { path: '/data', name: 'data', component: DataPage, meta: { area: 'data', title: 'Data' } },
  { path: '/data/settings', name: 'settings', component: SettingsPage, meta: { area: 'data', title: 'Settings', back: 'data' } },
  { path: '/data/import', name: 'note-import', component: NoteImportRoute, meta: { area: 'data', title: 'Import notes', back: 'data' } },
  { path: '/data/backup', name: 'backup', component: BackupRoute, meta: { area: 'data', title: 'Back up data', back: 'data' } },
  { path: '/data/restore', name: 'restore', component: RestoreRoute, meta: { area: 'data', title: 'Restore backup', back: 'data' } },
  // The purge page is rendered by App.vue, because it must work when storage cannot open.
  { path: '/data/purge', name: 'purge', component: { render: () => null }, meta: { area: 'data', title: 'Purge local data', back: 'data' } },
  // Addresses used before the app had areas, kept for bookmarks and installed apps.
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
