<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { Note } from '../../core/model'
import type { Storage } from '../../core/storage'
import { reportError } from '../../shared/reportError'

const props = defineProps<{ storage: Storage | null }>()
const notes = ref<readonly Note[]>([])
const loading = ref(true)
const error = ref(false)

async function load() {
  loading.value = true
  error.value = false
  try {
    if (!props.storage) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    notes.value = await props.storage.readNotes()
  } catch (cause) {
    reportError('Load notes', cause)
    error.value = true
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <h2>Notes</h2>
  <p><RouterLink :to="{ name: 'home' }">Home</RouterLink></p>
  <p><RouterLink :to="{ name: 'note-import' }">Import notes</RouterLink></p>
  <p
    v-if="loading"
    role="status"
  >
    Loading notes…
  </p>
  <div
    v-else-if="error"
    role="alert"
  >
    <p>Could not load your notes.</p>
    <button
      type="button"
      @click="load"
    >
      Try again
    </button>
  </div>
  <p v-else-if="notes.length === 0">
    No notes yet.
  </p>
  <ul v-else>
    <li
      v-for="note in notes"
      :key="note.id"
    >
      <RouterLink :to="{ name: 'note-edit', params: { noteId: note.id } }">
        {{ note.front }} — {{ note.back }}
      </RouterLink>
    </li>
  </ul>
</template>