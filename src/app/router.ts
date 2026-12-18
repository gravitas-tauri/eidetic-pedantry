import { createRouter, createWebHashHistory } from 'vue-router'
import { defineComponent, h, inject } from 'vue'
import HomePage from './HomePage.vue'
import NoteEditPage from '../modules/note-edit/NoteEditPage.vue'
import NoteListRoute from './NoteListRoute'
import { servicesKey } from './providers'

const NoteEditRoute = defineComponent({
  setup() {
    const services = inject(servicesKey)
    return () => h(NoteEditPage, { services: services?.value ?? null })
  },
})

export const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomePage },
    { path: '/notes', name: 'notes', component: NoteListRoute },
    { path: '/notes/:noteId/edit', name: 'note-edit', component: NoteEditRoute },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})