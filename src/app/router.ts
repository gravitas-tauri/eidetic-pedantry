import { createRouter, createWebHashHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { defineComponent, h, inject } from 'vue'
import LinkWordsRoute from './LinkWordsRoute'
import BackupRoute from './BackupRoute'
import DataPage from './DataPage.vue'
import NoteAddPage from './NoteAddPage.vue'
import NoteEditPage from '../modules/note-edit/NoteEditPage.vue'
import NoteListRoute from './NoteListRoute'
import RestoreRoute from './RestoreRoute'
import StudyPage from './StudyPage.vue'
import NoteImportPage from '../modules/note-import/NoteImportPage.vue'
import { decodeNoteFile, readNoteFile } from '../infra/importExport/noteFile'
import { servicesKey } from './providers'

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
  }
}

export const areas: readonly { area: Area, label: string, to: string }[] = [
  { area: 'study', label: 'Study', to: 'study' },
  { area: 'library', label: 'Library', to: 'library' },
  { area: 'data', label: 'Data', to: 'data' },
]

const NoteEditRoute = defineComponent({
  setup() {
    const services = inject(servicesKey)
    return () => h(NoteEditPage, { services: services?.value ?? null })
  },
})

const NoteImportRoute = defineComponent({
  setup() {
    const services = inject(servicesKey)
    return () => h(NoteImportPage, { services: services?.value ?? null, decodeNoteFile, readNoteFile })
  },
})

export const routes: RouteRecordRaw[] = [
  { path: '/', name: 'study', component: StudyPage, meta: { area: 'study', title: 'Study' } },
  { path: '/library', name: 'library', component: NoteListRoute, meta: { area: 'library', title: 'Library', action: { label: 'Add', to: 'note-add', icon: 'plus' } } },
  { path: '/library/link-words', name: 'link-words', component: LinkWordsRoute, meta: { area: 'library', title: 'Link words', back: 'library' } },
  { path: '/library/add', name: 'note-add', component: NoteAddPage, meta: { area: 'library', title: 'Add note', back: 'library' } },
  { path: '/library/:noteId/edit', name: 'note-edit', component: NoteEditRoute, meta: { area: 'library', title: 'Edit note', back: 'library' } },
  { path: '/data', name: 'data', component: DataPage, meta: { area: 'data', title: 'Data' } },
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
