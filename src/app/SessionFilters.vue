<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import { formKey, formTypes, languagePack, type InflectedFormSelection } from '../core/grammar'
import { cardTypeName, languageName } from '../core/model'
import { playableTypes } from '../core/preferences'
import { emptyFilter, type StudyFilter } from '../core/selection/filters'
import type { Storage } from '../core/storage'
import { reportError } from '../shared/reportError'
import { servicesKey } from './providers'

defineProps<{ disabled: boolean }>()
const filter = defineModel<StudyFilter>({ required: true })
const emit = defineEmits<{ ready: [value: boolean], change: [] }>()
const services = inject(servicesKey)
const library = shallowRef<Awaited<ReturnType<Storage['readLibrary']>>>()
const failed = ref(false)
const retry = ref<HTMLButtonElement>()
const panel = ref<HTMLFieldSetElement>()
const featureNames: Record<string, string> = {
  sg: 'singular', pl: 'plural', m: 'masculine', f: 'feminine', n: 'neuter', def: 'definite',
  nom: 'nominative', acc: 'accusative', dat: 'dative', gen: 'genitive', ind: 'indicative',
  pres: 'present', pc: 'passé composé', pret: 'preterite', perf: 'perfect', plup: 'pluperfect',
  fut1: 'future I', 1: 'first person', 2: 'second person', 3: 'third person',
}

function describe(features: string) {
  return features.split('.').map(key => Object.prototype.hasOwnProperty.call(featureNames, key) ? featureNames[key] : key).join(' · ')
}

async function load() {
  const retrying = failed.value
  emit('ready', false)
  failed.value = false
  try {
    if (!services?.value) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    library.value = await services.value.storage.readLibrary()
    emit('ready', true)
  } catch (cause) {
    reportError('Load session filters', cause)
    failed.value = true
  }
  if (retrying) {
    await nextTick()
    if (failed.value) retry.value?.focus()
    else panel.value?.focus()
  }
}
onMounted(load)

const target = computed(() => filter.value.targets.length === 1 ? filter.value.targets[0] : undefined)
const fields = computed(() => target.value ? languagePack(target.value)?.fields : undefined)
const groups = computed(() => {
  const decks = library.value?.decks ?? []
  const labels = (codes: string[]) => [...new Set(codes)].map(id => ({ id, label: languageName(id) }))
  const tags = [...new Set(library.value?.notes.flatMap(note => note.tags))].sort()
  const available = [
    { key: 'decks', title: 'Source decks', options: decks.map(deck => ({ id: deck.id, label: deck.name })) },
    { key: 'tags', title: 'Note tags · require all', options: tags.map(id => ({ id, label: id })) },
    { key: 'targets', title: 'Target languages', options: labels(decks.map(deck => deck.targetLanguageCode)) },
    { key: 'bases', title: 'Base languages', options: labels(decks.map(deck => deck.baseLanguageCode)) },
  ] as const
  // A running session may outlive the last note carrying a selected tag.
  return available.map(group => {
    const ids = new Set(group.options.map(option => option.id))
    const absent = filter.value[group.key].filter(id => !ids.has(id))
      .map(id => ({ id, label: group.key === 'decks' ? 'Removed deck' : id }))
    return { ...group, options: [...group.options, ...absent] }
  })
})
const types = computed(() => playableTypes.filter(type => target.value || type === 'recognition' || type === 'production'))
const forms = computed(() => {
  const data = library.value
  const options = new Map<string, InflectedFormSelection>()
  if (!data || !target.value) return []
  const decks = new Set(data.decks.filter(deck => deck.targetLanguageCode === target.value).map(deck => deck.id))
  const notes = new Set(data.notes.filter(note => decks.has(note.deckId)).map(note => note.id))
  for (const card of data.cards) {
    const kind = formTypes.find(type => type === card.type)
    const link = data.links.get(card.noteId)
    if (!kind || !card.form || !notes.has(card.noteId) || !filter.value.types.includes(kind) ||
      link?.type !== 'noteLinked' || link.lexemeId !== card.form.lexemeId) continue
    const form = { kind, features: card.form.features }
    options.set(formKey(form), form)
  }
  for (const form of filter.value.forms) options.set(formKey(form), form)
  return [...options.values()]
})

watch(target, () => {
  filter.value.grammar = Object.fromEntries((fields.value ?? []).map(field => [field.key, '']))
  filter.value.types = filter.value.types.filter(type => type === 'recognition' || type === 'production')
  filter.value.forms = []
})
watch(() => filter.value.types, types => {
  filter.value.forms = filter.value.forms.filter(form => types.includes(form.kind))
})
watch(filter, () => emit('change'), { deep: true })
</script>

<template>
  <div
    v-if="failed"
    role="alert"
  >
    Could not load session filters.
    <button
      ref="retry"
      type="button"
      @click="load"
    >
      Retry filters
    </button>
  </div>
  <p
    v-else-if="!library"
    role="status"
  >
    Loading session filters…
  </p>
  <fieldset
    v-else
    ref="panel"
    tabindex="-1"
    :disabled="disabled"
  >
    <legend>Session filters</legend>
    <p class="muted">
      Leave a group empty to include all. Overview counts and saved defaults stay unchanged.
    </p>
    <template
      v-for="group in groups"
      :key="group.key"
    >
      <details v-if="group.options.length">
        <summary>{{ group.title }} ({{ filter[group.key].length }})</summary>
        <label
          v-for="option in group.options"
          :key="option.id"
          class="check-choice"
        >
          <input
            v-model="filter[group.key]"
            type="checkbox"
            :value="option.id"
          >
          {{ option.label }}
        </label>
      </details>
    </template>
    <p
      v-if="!target"
      class="muted"
    >
      Choose one target language to filter grammar and inflected forms.
    </p>
    <label
      v-for="field in fields"
      :key="field.key"
    >
      {{ field.label }}
      <select v-model="filter.grammar[field.key]">
        <option value="">Any</option>
        <option
          v-for="(label, key) in field.choices"
          :key="key"
          :value="key"
        >{{ label }}</option>
      </select>
    </label>
    <details>
      <summary>Card types ({{ filter.types.length }})</summary>
      <label
        v-for="type in types"
        :key="type"
        class="check-choice"
      >
        <input
          v-model="filter.types"
          type="checkbox"
          :value="type"
        >
        {{ cardTypeName(type) }}
      </label>
    </details>
    <details v-if="forms.length">
      <summary>Inflected forms ({{ filter.forms.length }})</summary>
      <label
        v-for="form in forms"
        :key="formKey(form)"
        class="check-choice"
      >
        <input
          v-model="filter.forms"
          type="checkbox"
          :value="form"
        >
        {{ cardTypeName(form.kind) }} · {{ describe(form.features) }}
      </label>
    </details>
    <button
      type="button"
      @click="filter = emptyFilter()"
    >
      Clear filters
    </button>
  </fieldset>
</template>

<style scoped>
fieldset { min-width: 0; display: grid; gap: var(--space-3); }
summary { cursor: pointer; padding-block: var(--space-2); }
</style>
