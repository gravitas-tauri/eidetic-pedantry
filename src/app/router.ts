import { createRouter, createWebHashHistory } from 'vue-router'
import { defineComponent, h, inject } from 'vue'
import BackupRoute from './BackupRoute'
import HomePage from './HomePage.vue'
import NoteEditPage from '../modules/note-edit/NoteEditPage.vue'
import NoteListRoute from './NoteListRoute'
import RestoreRoute from './RestoreRoute'
import NoteImportPage from '../modules/note-import/NoteImportPage.vue'
import { decodeNoteFile, readNoteFile } from '../infra/importExport/noteFile'
import { servicesKey } from './providers'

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

export const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomePage },
    { path: '/purge', name: 'purge', component: { template: '<div />' } },
    { path: '/backup', name: 'backup', component: BackupRoute },
    { path: '/restore', name: 'restore', component: RestoreRoute },
    { path: '/notes', name: 'notes', component: NoteListRoute },
    { path: '/notes/import', name: 'note-import', component: NoteImportRoute },
    { path: '/notes/:noteId/edit', name: 'note-edit', component: NoteEditRoute },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})