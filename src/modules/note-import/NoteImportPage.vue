<script setup lang="ts">
import { computed, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { addNotes, defaultLanguage } from '../capture'
import type { CaptureServices } from '../capture'
import { planImport } from './index'
import type { ImportRow } from './index'
import type { Note } from '../../core/model'
import { reportError } from '../../shared/reportError'

type Delimiter = ',' | '\t' | ';'
interface FileData { layout: 'simple' | 'app'; delimiter: Delimiter; ignoredColumns: string[]; rows: ImportRow[] }
const props = defineProps<{
  services: CaptureServices | null
  decodeNoteFile: (bytes: Uint8Array) => string
  readNoteFile: (text: string, delimiter?: Delimiter) => FileData
}>()
const bytes = ref<Uint8Array | null>(null)
const file = ref<FileData | null>(null)
const existing = ref<readonly Note[]>([])
const deckLanguage = ref<string | null>(null)
const language = ref('')
const state = ref<'idle' | 'reading' | 'preview' | 'saving' | 'saved' | 'error'>('idle')
const message = ref('')
const result = ref({ added: 0, duplicates: 0, problems: 0 })
const plan = computed(() => file.value ? planImport(file.value.rows, existing.value, language.value || null) : null)
onBeforeRouteLeave(() => state.value !== 'saving')

async function read(delimiter?: Delimiter) {
  if (!bytes.value || !props.services) return false
  state.value = 'reading'
  let notes: readonly Note[]
  let currentLanguage: string | null
  try {
    ;[notes, currentLanguage] = await Promise.all([props.services.storage.readNotes(), defaultLanguage(props.services)])
  } catch (error) {
    reportError('Load notes for import', error)
    message.value = 'Could not load notes. Please try again.'
    state.value = 'error'
    return false
  }
  try {
    const parsed = props.readNoteFile(props.decodeNoteFile(bytes.value), delimiter)
    existing.value = notes
    deckLanguage.value = currentLanguage
    file.value = parsed
    const languages = new Set(parsed.rows.map(row => row.languageCode).filter((value): value is string => value !== undefined))
    const suggested = languages.size === 1 ? [...languages][0] : undefined
    language.value = currentLanguage ?? (suggested && ['fr', 'de', 'es', 'it'].includes(suggested) ? suggested : '')
    message.value = ''
    state.value = 'preview'
    return true
  } catch (error) {
    message.value = error instanceof Error ? error.message : 'Could not read the file.'
    state.value = 'error'
    return false
  }
}

async function choose(event: Event) {
  const selected = (event.target as HTMLInputElement).files?.[0]
  if (!selected) return
  bytes.value = null
  state.value = 'reading'
  try {
    bytes.value = new Uint8Array(await selected.arrayBuffer())
    await read()
  } catch (error) {
    reportError('Read note file', error)
    message.value = 'Could not read the file. Choose another file.'
    state.value = 'error'
  }
}

async function save() {
  if (!props.services || !plan.value || !language.value || !plan.value.notes.length || state.value !== 'preview') return
  const current = plan.value
  const selectedLanguage = language.value
  message.value = ''
  state.value = 'saving'
  try {
    await addNotes(current.notes.map(row => ({ front: row.front, back: row.back, context: row.context ?? '', source: row.source ?? '', tags: row.tags, languageCode: selectedLanguage })), props.services)
    result.value = { added: current.notes.length, duplicates: current.duplicates, problems: current.problems.length }
    state.value = 'saved'
  } catch (error) {
    message.value = ''
    try {
      const currentLanguage = await defaultLanguage(props.services)
      if (currentLanguage && currentLanguage !== selectedLanguage) {
        if (await read(file.value?.delimiter)) {
          message.value = `The default deck language is now ${currentLanguage}. Check the updated preview.`
        }
        return
      }
    } catch (cause) { reportError('Reload default deck after import failure', cause) }
    reportError('Import notes', error)
    message.value = 'Could not import notes. Your preview is still here; try again.'
    state.value = 'preview'
  }
}

function reset() {
  bytes.value = null
  file.value = null
  message.value = ''
  state.value = 'idle'
}
</script>

<template>
  <p class="muted">
    Choose a UTF-8 or Unicode text file with front and back columns, or an app note file. Files stay on this device.
  </p>
  <div aria-live="polite">
    <p v-if="state === 'reading'">
      Reading file…
    </p>
    <p v-if="state === 'saving'">
      Importing notes…
    </p>
    <p v-if="message">
      {{ message }}
    </p>
    <div
      v-if="state === 'saved'"
      class="panel"
    >
      <p>Added {{ result.added }} notes; skipped {{ result.duplicates }} duplicate notes and {{ result.problems }} problem rows.</p>
      <p><RouterLink :to="{ name: 'library' }">View notes</RouterLink></p>
      <button
        type="button"
        @click="reset"
      >
        Import another file
      </button>
    </div>
    <div
      v-if="state === 'preview' && file && plan"
      class="panel form-panel"
    >
      <p>Layout: {{ file.layout }}. Ignored columns: {{ file.ignoredColumns.join(', ') || 'none' }}.</p>
      <label>Delimiter
        <select
          :value="file.delimiter"
          @change="read(($event.target as HTMLSelectElement).value as Delimiter)"
        >
          <option value=",">Comma</option><option value="&#9;">Tab</option><option value=";">Semicolon</option>
        </select>
      </label>
      <p v-if="deckLanguage">
        Deck language: {{ deckLanguage }}
      </p>
      <label v-else>Language
        <select v-model="language">
          <option value="">Choose a language</option><option value="fr">French</option><option value="de">German</option><option value="es">Spanish</option><option value="it">Italian</option>
        </select>
      </label>
      <p>{{ plan.notes.length }} notes to add; {{ plan.duplicates }} duplicate notes and {{ plan.problems.length }} problem rows skipped.</p>
      <ul v-if="plan.problems.length">
        <li
          v-for="problem in plan.problems.slice(0, 20)"
          :key="problem.number"
        >
          Row {{ problem.number }}: {{ problem.reason }}
        </li>
      </ul>
      <p v-if="plan.problems.length > 20">
        And {{ plan.problems.length - 20 }} more problem rows.
      </p>
      <p v-if="!plan.notes.length && !file.rows.length">
        The file has no note rows.
      </p>
      <p v-else-if="!plan.notes.length && plan.problems.length">
        No notes can be added; check the problem rows above.
      </p>
      <p v-else-if="!plan.notes.length">
        All notes are duplicates.
      </p>
      <button
        v-if="plan.notes.length"
        type="button"
        class="button-primary"
        :disabled="!language"
        @click="save"
      >
        Import {{ plan.notes.length }} notes<span v-if="plan.problems.length">, skip {{ plan.problems.length }} rows</span>
      </button>
      <button
        type="button"
        @click="reset"
      >
        Choose another file
      </button>
    </div>
  </div>
  <label
    v-if="state === 'idle' || state === 'error'"
    class="file-picker"
  >Note file
    <input
      type="file"
      accept=".csv,.tsv,.txt"
      @change="choose"
    >
  </label>
  <button
    v-if="state === 'error' && bytes"
    type="button"
    @click="read()"
  >
    Try again
  </button>
</template>