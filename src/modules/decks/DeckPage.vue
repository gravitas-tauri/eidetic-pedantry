<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { DEFAULT_DECK_ID, languages, languageName, type Deck, type DefaultCardType } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import { StaleDeckError, deckNameTaken, type DeckCommand, type Storage } from '../../core/storage'
import LanguageChoices from '../../shared/LanguageChoices.vue'
import { reportError } from '../../shared/reportError'

const props = defineProps<{ services: { storage: Storage, clock: Clock, ids: IdGenerator } }>()
const decks = shallowRef<readonly Deck[]>([])
const counts = shallowRef(new Map<string, number>())
const state = ref<'loading' | 'failed' | 'ready' | 'conflict'>('loading')
const mode = ref<'create' | 'rename' | 'delete' | 'defaults' | null>(null)
const selected = shallowRef<Deck>()
const name = ref('')
const cardTypes = ref<DefaultCardType[]>([])
const pair = ref({ targetLanguageCode: '', baseLanguageCode: '' })
const saving = ref(false)
const notice = ref('')
const error = ref('')
const form = ref<HTMLFormElement>()
const create = ref<HTMLButtonElement>()
const retry = ref<HTMLButtonElement>()
let opener: HTMLElement | null = null
let active = true

function beforeUnload(event: BeforeUnloadEvent) {
  if (!saving.value) return
  event.preventDefault()
  event.returnValue = ''
}

onBeforeUnmount(() => {
  active = false
  window.removeEventListener('beforeunload', beforeUnload)
})
onBeforeRouteLeave(() => !saving.value)
onMounted(() => {
  window.addEventListener('beforeunload', beforeUnload)
  void load(false)
})

async function load(focus = true) {
  state.value = 'loading'
  mode.value = null
  try {
    const library = await props.services.storage.readLibrary()
    if (!active) return
    const totals = new Map<string, number>()
    for (const note of library.notes) totals.set(note.deckId, (totals.get(note.deckId) ?? 0) + 1)
    counts.value = totals
    decks.value = library.decks
    state.value = 'ready'
  } catch (cause) {
    reportError('Load decks', cause)
    state.value = 'failed'
  }
  await nextTick()
  if (focus) create.value?.focus()
  retry.value?.focus()
}

async function start(event: MouseEvent, action: NonNullable<typeof mode.value>, deck?: Deck) {
  opener = event.currentTarget as HTMLElement
  mode.value = action
  selected.value = deck
  name.value = deck?.name ?? ''
  cardTypes.value = deck ? [...(deck.cardTypes ?? ['recognition'])] : ['recognition', 'production']
  pair.value = { targetLanguageCode: '', baseLanguageCode: '' }
  error.value = notice.value = ''
  await nextTick()
  form.value?.querySelector<HTMLElement>('input, button')?.focus()
}

async function cancel() {
  mode.value = null
  await nextTick()
  opener?.focus()
}

async function reloadConflict() {
  if (mode.value !== 'defaults' || !selected.value) return load()
  try {
    const library = await props.services.storage.readLibrary()
    if (!active) return
    const current = library.decks.find(deck => deck.id === selected.value?.id)
    if (!current) {
      error.value = 'This deck no longer exists. Discard the draft to reload the list.'
      return
    }
    selected.value = current
    state.value = 'ready'
    error.value = 'Deck changed in another window. Review your choices and save again.'
    await nextTick()
    form.value?.querySelector<HTMLInputElement>('input')?.focus()
  } catch (cause) {
    reportError('Reload decks', cause)
    error.value = 'Couldn’t load decks. Try again.'
  }
}

function validate() {
  const messages: string[] = []
  if (mode.value === 'defaults') {
    error.value = cardTypes.value.length ? '' : 'Choose at least one card type.'
    if (error.value) form.value?.querySelector<HTMLInputElement>('input')?.focus()
    return !error.value
  }
  if (!name.value.trim()) messages.push('Enter a deck name.')
  else if (deckNameTaken(decks.value, name.value, selected.value?.id)) messages.push('Choose a different deck name.')
  let invalid: HTMLElement | null | undefined = messages.length ? form.value?.querySelector('input') : undefined
  if (mode.value === 'create') {
    const { targetLanguageCode: target, baseLanguageCode: base } = pair.value
    if (!target) messages.push('Choose a target language.')
    if (!base) messages.push('Choose a base language.')
    if (target && target === base) messages.push('Choose two different languages.')
    if (messages.length) invalid ??= form.value?.querySelectorAll('select')[target ? 1 : 0]
    if (!cardTypes.value.length) {
      messages.push('Choose at least one card type.')
      invalid ??= form.value?.querySelector<HTMLInputElement>('input[type=checkbox]')
    }
  }
  error.value = messages.join(' ')
  invalid?.focus()
  return !messages.length
}

async function submit() {
  const action = mode.value
  if (!action || saving.value || (action !== 'delete' && !validate())) return
  const expected = selected.value
  if (expected && action === 'rename' && name.value.trim() === expected.name) return
  saving.value = true
  error.value = ''
  const { storage, ids, clock } = props.services
  try {
    const command: DeckCommand = !expected
      ? { kind: 'create', deck: { id: ids.generate(), schemaVersion: 2, name: name.value, ...pair.value, cardTypes: [...cardTypes.value] } }
      : action === 'delete' ? { kind: 'delete', expected }
        : action === 'defaults' ? { kind: 'defaults', expected, cardTypes: [...cardTypes.value] }
          : { kind: 'rename', expected, name: name.value }
    await storage.appendDeckChange(command, ids.generate(), clock.now())
  } catch (cause) {
    if (cause instanceof StaleDeckError) state.value = 'conflict'
    else {
      reportError('Save deck', cause)
      error.value = 'Couldn’t save deck changes. Try again.'
    }
    return
  } finally {
    saving.value = false
    await nextTick()
    retry.value?.focus()
    if (error.value) form.value?.querySelector<HTMLButtonElement>('button[type=submit]')?.focus()
  }
  if (!active) return
  notice.value = { create: 'Deck created.', rename: 'Deck renamed.', delete: 'Deck deleted.', defaults: 'Card defaults saved.' }[action]
  await load()
}
</script>

<template>
  <p role="status">
    {{ saving ? 'Saving…' : notice }}
  </p>
  <p
    v-if="state === 'loading'"
    role="status"
  >
    Loading decks…
  </p>
  <div
    v-else-if="state !== 'ready'"
    role="alert"
  >
    <p>{{ state === 'failed' ? 'Couldn’t load decks.' : 'Decks changed in another window. Check the list and try again.' }}</p>
    <button
      ref="retry"
      @click="state === 'conflict' ? reloadConflict() : load()"
    >
      {{ state === 'failed' ? 'Retry' : 'Reload decks' }}
    </button>
    <p v-if="error">
      {{ error }}
    </p>
    <button
      v-if="state === 'conflict' && mode === 'defaults'"
      @click="load()"
    >
      Discard draft and reload
    </button>
  </div>
  <form
    v-else-if="mode"
    ref="form"
    class="form-panel"
    novalidate
    @submit.prevent="submit"
    @keydown.esc.prevent="!saving && cancel()"
  >
    <h2 v-if="mode === 'delete'">
      Delete the empty deck ‘{{ selected?.name }}’?
    </h2>
    <fieldset
      v-else-if="mode === 'defaults'"
      :disabled="saving"
    >
      <legend>Card defaults for {{ selected?.name }}</legend>
      <p>These defaults apply to future notes; existing cards are unchanged.</p>
      <label class="check-choice"><input
        v-model="cardTypes"
        type="checkbox"
        value="recognition"
      > Recognition</label>
      <label class="check-choice"><input
        v-model="cardTypes"
        type="checkbox"
        value="production"
      > Production</label>
    </fieldset>
    <template v-else>
      <h2>{{ selected ? 'Rename deck' : 'Create deck' }}</h2>
      <label>Name
        <input
          v-model="name"
          required
          :disabled="saving"
        >
      </label>
      <p v-if="selected">
        {{ languageName(selected.targetLanguageCode) }} → {{ languageName(selected.baseLanguageCode) }}
      </p>
      <fieldset
        v-else
        :disabled="saving"
      >
        <LanguageChoices
          v-model="pair"
          :languages="languages"
        />
      </fieldset>
      <fieldset
        v-if="mode === 'create'"
        :disabled="saving"
      >
        <legend>Card defaults</legend>
        <label class="check-choice"><input
          v-model="cardTypes"
          type="checkbox"
          value="recognition"
        > Recognition</label>
        <label class="check-choice"><input
          v-model="cardTypes"
          type="checkbox"
          value="production"
        > Production</label>
      </fieldset>
    </template>
    <p
      v-if="error"
      class="field-error"
      role="alert"
    >
      {{ error }}
    </p>
    <div class="form-actions">
      <button
        type="button"
        :disabled="saving"
        @click="cancel"
      >
        Cancel
      </button>
      <button
        type="submit"
        :class="mode === 'delete' ? 'button-danger' : 'button-primary'"
        :disabled="saving || (mode === 'rename' && name.trim() === selected?.name)"
      >
        {{ mode === 'delete' ? 'Delete deck' : 'Save' }}
      </button>
    </div>
  </form>
  <div
    v-if="state === 'ready'"
    v-show="!mode"
    class="decks"
  >
    <p v-if="!decks.length">
      No decks yet.
    </p>
    <button
      ref="create"
      class="button-primary"
      @click="start($event, 'create')"
    >
      Create deck
    </button>
    <section
      v-for="deck in decks"
      :key="deck.id"
      class="panel"
      :aria-label="deck.name"
    >
      <h2>{{ deck.name }}</h2>
      <p>{{ languageName(deck.targetLanguageCode) }} → {{ languageName(deck.baseLanguageCode) }} · {{ counts.get(deck.id) ?? 0 }} {{ counts.get(deck.id) === 1 ? 'note' : 'notes' }}</p>
      <button @click="start($event, 'defaults', deck)">
        Card defaults
      </button>
      <p
        v-if="deck.id === DEFAULT_DECK_ID"
        class="muted"
      >
        Default is reserved for adding and importing notes.
      </p>
      <template v-else>
        <p
          v-if="counts.has(deck.id)"
          class="muted"
        >
          Only empty decks can be deleted.
        </p>
        <div class="form-actions">
          <button @click="start($event, 'rename', deck)">
            Rename
          </button>
          <button
            v-if="!counts.has(deck.id)"
            class="button-danger-quiet"
            @click="start($event, 'delete', deck)"
          >
            Delete
          </button>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped>
.decks { display: grid; gap: var(--space-3); }
.decks, form { overflow-wrap: anywhere; grid-template-columns: minmax(0, 1fr); }
</style>
