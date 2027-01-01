<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from 'vue-router'
import { DEFAULT_DECK_ID, languages, languageName, type Deck, type Note } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import { StaleDeckError, deckNameTaken, type DeckCommand, type Storage } from '../../core/storage'
import LanguageChoices from '../../shared/LanguageChoices.vue'
import AddNotes from '../../shared/ui/AddNotes.vue'
import AppIcon from '../../shared/ui/AppIcon.vue'
import AppDialog from '../../shared/ui/AppDialog.vue'
import ListRow from '../../shared/ui/ListRow.vue'
import { headerActionTarget, pageHeaderKey } from '../../shared/ui/pageHeader'
import { NoteSummary } from '../note-list'
import { LibraryLinks, type Linking } from '../lexicon'
import { reportError } from '../../shared/reportError'

const props = defineProps<{ deckId?: string, services: { linking?: Linking, storage: Storage, clock: Clock, ids: IdGenerator } }>()
/** The deck in the address does not exist. Carries the loaded notes. */
const emit = defineEmits<{ missing: [notes: readonly Note[]] }>()
const decks = shallowRef<readonly Deck[]>([])
const router = useRouter()
const header = inject(pageHeaderKey, null)
const deck = computed(() => decks.value.find(item => item.id === props.deckId))
const notes = shallowRef<readonly Note[]>([])
const noteCards = shallowRef(new Map<string, number>())
const grammarConflicts = shallowRef(new Set<string>())
const linkedWords = shallowRef(new Map<string, { lemma: string, details: string }>())
const counts = shallowRef(new Map<string, number>())
const cardCounts = shallowRef(new Map<string, number>())
const state = ref<'loading' | 'failed' | 'ready' | 'conflict'>('loading')
const mode = ref<'create' | 'rename' | 'delete' | null>(null)
const name = ref('')
const description = ref('')
const unchanged = computed(() => mode.value === 'rename' && name.value.trim() === deck.value?.name &&
  description.value.trim() === (deck.value.description ?? ''))
const pair = ref({ targetLanguageCode: '', baseLanguageCode: '' })
const saving = ref(false)
const message = router.options.history.state?.notice
const notice = ref(message === 'Deck created.' || message === 'Deck deleted.' || message === 'Note deleted' ? message as string : '')
const error = ref('')
const form = ref<HTMLFormElement>()
const create = ref<HTMLButtonElement>()
const retry = ref<HTMLButtonElement>()
const rename = ref<HTMLButtonElement>()
const summary = ref<HTMLElement>()
let active = true

function beforeUnload(event: BeforeUnloadEvent) {
  if (!saving.value) return
  event.preventDefault()
  event.returnValue = ''
}

onBeforeUnmount(() => {
  active = false
  if (header) header.title = null
  window.removeEventListener('beforeunload', beforeUnload)
})
onBeforeRouteLeave(() => !saving.value)
onBeforeRouteUpdate(() => !saving.value)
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
    const noteDecks = new Map<string, string>()
    const members: Note[] = []
    for (const note of library.notes) {
      totals.set(note.deckId, (totals.get(note.deckId) ?? 0) + 1)
      noteDecks.set(note.id, note.deckId)
      if (note.deckId === props.deckId) members.push(note)
    }
    counts.value = totals
    notes.value = members
    const byNote = new Map<string, number>()
    const cards = new Map<string, number>()
    for (const card of library.cards) {
      const deckId = noteDecks.get(card.noteId)
      if (deckId === props.deckId) byNote.set(card.noteId, (byNote.get(card.noteId) ?? 0) + 1)
      if (deckId) cards.set(deckId, (cards.get(deckId) ?? 0) + 1)
    }
    noteCards.value = byNote
    cardCounts.value = cards
    decks.value = library.decks
    if (props.deckId && !deck.value) emit('missing', library.notes)
    if (header) header.title = deck.value?.name ?? null
    state.value = 'ready'
  } catch (cause) {
    reportError('Load decks', cause)
    state.value = 'failed'
  }
  await nextTick()
  if (retry.value) retry.value.focus()
  else if (notice.value === 'Note deleted') summary.value?.focus()
  else if (focus) {
    const target = rename.value && !rename.value.disabled ? rename.value : summary.value ?? create.value
    target?.focus()
  }
}

function detail(item: Deck) {
  const count = counts.value.get(item.id) ?? 0
  const cards = cardCounts.value.get(item.id) ?? 0
  return `${languageName(item.targetLanguageCode)} → ${languageName(item.baseLanguageCode)} · ${count} ${count === 1 ? 'Note' : 'Notes'}, ${cards} ${cards === 1 ? 'Card' : 'Cards'}`
}

function start(action: NonNullable<typeof mode.value>) {
  mode.value = action
  name.value = deck.value?.name ?? ''
  description.value = deck.value?.description ?? ''
  pair.value = { targetLanguageCode: '', baseLanguageCode: '' }
  error.value = notice.value = ''
}

function validate() {
  const messages: string[] = []
  if (!name.value.trim()) messages.push('Enter a deck name.')
  else if (deckNameTaken(decks.value, name.value, deck.value?.id)) messages.push('Choose a different deck name.')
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
  const expected = deck.value
  if (unchanged.value) return
  saving.value = true
  error.value = ''
  const { storage, ids, clock } = props.services
  let command: DeckCommand
  try {
    command = !expected
      ? { kind: 'create', deck: { id: ids.generate(), schemaVersion: 2, name: name.value, description: description.value, ...pair.value, cardTypes: ['recognition', 'production'] } }
      : action === 'delete' ? { kind: 'delete', expected }
        : { kind: 'rename', expected, name: name.value, description: description.value }
    await storage.appendDeckChange(command, ids.generate(), clock.now())
  } catch (cause) {
    if (cause instanceof StaleDeckError) {
      mode.value = null
      state.value = 'conflict'
    } else {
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
  mode.value = null
  if (command.kind === 'create') {
    await router.push({ name: 'deck', params: { deckId: command.deck.id }, state: { notice: 'Deck created.' } })
  } else if (command.kind === 'delete') {
    await router.replace({ name: 'decks', state: { notice: 'Deck deleted.' } })
  } else {
    notice.value = expected?.name === name.value.trim() ? 'Description saved.' : 'Deck renamed.'
    await load()
  }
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
  <template v-else>
    <Teleport
      defer
      :to="headerActionTarget"
      :disabled="!header"
    >
      <button
        v-if="!deckId"
        ref="create"
        class="button-primary button-small"
        aria-haspopup="dialog"
        @click="start('create')"
      >
        <AppIcon name="plus" />New deck
      </button>
      <AddNotes
        v-else-if="deck"
        :deck="deck"
      />
    </Teleport>
    <template v-if="!deckId">
      <p v-if="!decks.length">
        No decks yet.
      </p>
      <div
        v-else
        class="rows"
      >
        <ListRow
          v-for="item in decks"
          :key="item.id"
          cue="page"
          :title="item.name"
          :detail="detail(item)"
          :to="{ name: 'deck', params: { deckId: item.id } }"
        />
      </div>
    </template>
    <template v-else-if="deck">
      <h2 v-if="!header">
        {{ deck.name }}
      </h2>
      <p
        ref="summary"
        class="muted"
        tabindex="-1"
      >
        {{ detail(deck) }}
      </p>
      <p
        v-if="deck.description"
        class="description"
      >
        {{ deck.description }}
      </p>
      <div class="form-actions">
        <button
          ref="rename"
          aria-haspopup="dialog"
          :disabled="deck.id === DEFAULT_DECK_ID"
          @click="start('rename')"
        >
          Rename deck
        </button>
        <button
          class="button-danger"
          aria-haspopup="dialog"
          :disabled="deck.id === DEFAULT_DECK_ID || !!notes.length"
          @click="start('delete')"
        >
          Delete deck
        </button>
      </div>
      <p
        v-if="deck.id === DEFAULT_DECK_ID"
        class="muted"
      >
        Default cannot be renamed or deleted.
      </p>
      <p
        v-else-if="notes.length"
        class="muted"
      >
        Only empty decks can be deleted.
      </p>
      <h2>Notes</h2>
      <p v-if="!notes.length">
        No notes yet.
      </p>
      <LibraryLinks
        v-if="services.linking && notes.length"
        :service="services.linking"
        :count="notes.length"
        summary-only
        @conflicts="grammarConflicts = $event"
        @linked="linkedWords = $event"
      />
      <div
        v-if="notes.length"
        class="rows"
      >
        <RouterLink
          v-for="note in notes"
          :key="note.id"
          class="note-row"
          :to="{ name: 'note-edit', params: { noteId: note.id }, query: { fromDeck: deck.id } }"
        >
          <NoteSummary
            :note="note"
            :deck="deck"
            :count="noteCards.get(note.id) ?? 0"
            :linked="linkedWords.get(note.id)"
            :conflict="grammarConflicts.has(note.id)"
          />
          <span aria-hidden="true">›</span>
        </RouterLink>
      </div>
    </template>
    <p
      v-else
      ref="summary"
      tabindex="-1"
    >
      This deck is unavailable. <RouterLink :to="{ name: 'decks' }">Return to Decks</RouterLink>
    </p>
  </template>
  <AppDialog
    :open="!!mode"
    :busy="saving"
    :title="mode === 'delete' ? 'Delete deck' : mode === 'rename' ? 'Rename deck' : 'New deck'"
    @cancel="mode = null"
  >
    <form
      v-if="mode"
      ref="form"
      class="form-panel"
      novalidate
      @submit.prevent="submit"
    >
      <p v-if="mode === 'delete'">
        Delete the empty deck ‘{{ deck?.name }}’?
      </p>
      <template v-else>
        <label>Name
          <input
            v-model="name"
            data-initial-focus
            required
            :disabled="saving"
          >
        </label>
        <label>Description (optional)
          <textarea
            v-model="description"
            rows="3"
            :disabled="saving"
          />
        </label>
        <p v-if="deck">
          {{ languageName(deck.targetLanguageCode) }} → {{ languageName(deck.baseLanguageCode) }}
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
          :data-initial-focus="mode === 'delete' ? '' : undefined"
          @click="mode = null"
        >
          Cancel
        </button>
        <button
          type="submit"
          :class="mode === 'delete' ? 'button-danger' : 'button-primary'"
          :disabled="saving || unchanged"
        >
          {{ mode === 'delete' ? 'Delete deck' : 'Save' }}
        </button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.description { white-space: pre-wrap; overflow-wrap: anywhere; }
.note-row { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); text-decoration: none; }
.note-row:focus-visible { outline-offset: -3px; }
.note-row > span { font-size: 1.375rem; }
</style>
