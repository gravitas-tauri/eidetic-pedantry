<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { DEFAULT_DECK_ID, languages, languageName, type Deck } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import { StaleDeckError, deckNameTaken, type DeckCommand, type Storage } from '../../core/storage'
import LanguageChoices from '../../shared/LanguageChoices.vue'
import AppIcon from '../../shared/ui/AppIcon.vue'
import { reportError } from '../../shared/reportError'

const props = defineProps<{ services: { storage: Storage, clock: Clock, ids: IdGenerator } }>()
const decks = shallowRef<readonly Deck[]>([])
const counts = shallowRef(new Map<string, number>())
const cardCounts = shallowRef(new Map<string, number>())
const state = ref<'loading' | 'failed' | 'ready' | 'conflict'>('loading')
const mode = ref<'create' | 'rename' | 'delete' | null>(null)
const selected = shallowRef<Deck>()
const name = ref('')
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
    const noteDecks = new Map(library.notes.map(note => [note.id, note.deckId]))
    const cards = new Map<string, number>()
    for (const card of library.cards) {
      const deckId = noteDecks.get(card.noteId)
      if (deckId) cards.set(deckId, (cards.get(deckId) ?? 0) + 1)
    }
    cardCounts.value = cards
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

function validate() {
  const messages: string[] = []
  if (!name.value.trim()) messages.push('Enter a deck name.')
  else if (deckNameTaken(decks.value, name.value, selected.value?.id)) messages.push('Choose a different deck name.')
  let invalid: HTMLElement | null | undefined = messages.length ? form.value?.querySelector('input') : undefined
  if (mode.value === 'create') {
    const { targetLanguageCode: target, baseLanguageCode: base } = pair.value
    if (!target) messages.push('Choose a target language.')
    if (!base) messages.push('Choose a base language.')
    if (target && target === base) messages.push('Choose two different languages.')
    if (messages.length) invalid ??= form.value?.querySelectorAll('select')[target ? 1 : 0]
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
      ? { kind: 'create', deck: { id: ids.generate(), schemaVersion: 2, name: name.value, ...pair.value, cardTypes: ['recognition', 'production'] } }
      : action === 'delete' ? { kind: 'delete', expected }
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
  notice.value = { create: 'Deck created.', rename: 'Deck renamed.', delete: 'Deck deleted.' }[action]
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
      @click="load()"
    >
      {{ state === 'failed' ? 'Retry' : 'Reload decks' }}
    </button>
    <p v-if="error">
      {{ error }}
    </p>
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
      class="deck-row"
      :aria-label="deck.name"
    >
      <div class="deck-text">
        <h2>{{ deck.name }}</h2>
        <p class="muted">
          {{ languageName(deck.targetLanguageCode) }} → {{ languageName(deck.baseLanguageCode) }} · {{ counts.get(deck.id) ?? 0 }} {{ counts.get(deck.id) === 1 ? 'Note' : 'Notes' }}, {{ cardCounts.get(deck.id) ?? 0 }} {{ cardCounts.get(deck.id) === 1 ? 'Card' : 'Cards' }}
        </p>
      </div>
      <button
        class="row-action"
        :aria-label="`Edit ${deck.name}`"
        :title="deck.id === DEFAULT_DECK_ID ? 'Default is reserved for adding and importing notes.' : `Edit ${deck.name}`"
        :disabled="deck.id === DEFAULT_DECK_ID"
        @click="start($event, 'rename', deck)"
      >
        <AppIcon name="edit" />
      </button>
      <button
        class="row-action danger"
        :aria-label="`Delete ${deck.name}`"
        :title="deck.id === DEFAULT_DECK_ID ? 'Default is reserved for adding and importing notes.' : counts.has(deck.id) ? 'Only empty decks can be deleted.' : `Delete ${deck.name}`"
        :disabled="deck.id === DEFAULT_DECK_ID || counts.has(deck.id)"
        @click="start($event, 'delete', deck)"
      >
        <AppIcon name="trash" />
      </button>
    </section>
  </div>
</template>

<style scoped>
.decks { display: grid; gap: var(--space-3); }
.decks, form { overflow-wrap: anywhere; grid-template-columns: minmax(0, 1fr); }
.deck-row { display: flex; align-items: center; gap: var(--space-1); padding: var(--space-2) 0; border-bottom: 1px solid var(--color-line); }
.deck-text { flex: 1; min-width: 0; }
.deck-text h2 { font-size: var(--text-lg); line-height: 1.25; }
.deck-text p { margin: 0; }
.row-action { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; padding: 0; border: 0; background: none; color: var(--color-ink); }
.row-action.danger { color: var(--color-danger); }
.row-action:disabled { opacity: .4; }
</style>
