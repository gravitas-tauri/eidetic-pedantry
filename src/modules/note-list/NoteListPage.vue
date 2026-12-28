<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { languageName, type Deck, type Note } from '../../core/model'
import { reportError } from '../../shared/reportError'
import AppIcon from '../../shared/ui/AppIcon.vue'
import { LibraryLinks } from '../lexicon'
import { DeleteNoteDialog } from '../note-edit'
import type { NoteEditServices } from '../note-edit'
import { filterNotes } from './filterNotes'

const props = defineProps<{ services: NoteEditServices | null }>()
const router = useRouter()
const decks = shallowRef(new Map<string, Deck>())
const notes = shallowRef<readonly Note[]>([])
const grammarConflicts = shallowRef(new Set<string>())
const linkedWords = shallowRef(new Map<string, { lemma: string, details: string }>())
const cardCounts = shallowRef<ReadonlyMap<string, number>>(new Map())
const loading = ref(true)
const error = ref(false)
const announcement = ref('')
const deleting = shallowRef<Note | null>(null)
const staleAfterConflict = ref(false)
const deletionPending = ref(false)

// Stay until a deletion finishes, so its result, or an error with a retry, is seen.
onBeforeRouteLeave(() => !deletionPending.value)
function beforeUnload(event: BeforeUnloadEvent) {
  if (deletionPending.value) {
    event.preventDefault()
    event.returnValue = ''
  }
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
const countLine = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)
const search = ref<HTMLInputElement | null>(null)
const emptyFilters = { text: '', deckId: '', tag: '', language: '' }
const filters = ref({ ...emptyFilters })
const hasFilters = computed(() => Object.values(filters.value).some(Boolean))
const tags = computed(() => {
  const values = new Set(notes.value.flatMap(note => note.tags))
  // Keep the selected tag visible after deleting its last note.
  if (filters.value.tag) values.add(filters.value.tag)
  return [...values].sort()
})
const languages = computed(() => [...new Set([...decks.value.values()].map(deck => deck.targetLanguageCode))])
const results = computed(() => filterNotes(notes.value, decks.value, filters.value))
const countText = computed(() => {
  if (!notes.value.length) return 'No notes yet.'
  const count = results.value.length
  if (!count) return `No matching notes. 0 of ${notes.value.length} ${notes.value.length === 1 ? 'note' : 'notes'}`
  return `${count} ${count === 1 ? 'note' : 'notes'} of ${notes.value.length}`
})

function clearFilters() {
  filters.value = { ...emptyFilters }
  search.value?.focus()
}

async function load() {
  loading.value = true
  error.value = false
  try {
    if (!props.services) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    const { notes: savedNotes, cards, decks: savedDecks } = await props.services.storage.readLibrary()
    decks.value = new Map(savedDecks.map(deck => [deck.id, deck]))
    const counts = new Map<string, number>()
    for (const card of cards) counts.set(card.noteId, (counts.get(card.noteId) ?? 0) + 1)
    notes.value = savedNotes
    cardCounts.value = counts
  } catch (cause) {
    reportError('Load notes', cause)
    error.value = true
  } finally {
    loading.value = false
  }
}

/** Try again disappears once loading succeeds, so focus moves to the note count. */
async function retry() {
  await load()
  if (error.value) return
  await nextTick()
  countLine.value?.focus()
}

function cardsFor(note: Note) {
  const count = cardCounts.value.get(note.id) ?? 0
  return count === 1 ? '1 card' : `${count} cards`
}

/** Focus the control nearest to where a row was: its own Delete, the Edit at its position, or the count. */
async function focusNear(noteId: string, index: number) {
  await nextTick()
  const own = [...list.value?.querySelectorAll<HTMLElement>('[data-delete]') ?? []].find(button => button.dataset.delete === noteId)
  const edits = list.value?.querySelectorAll<HTMLElement>('[data-edit]') ?? []
  const target = own ?? edits[Math.min(index, edits.length - 1)] ?? countLine.value
  target?.focus()
}

async function deleted() {
  const removed = deleting.value
  if (!removed) return
  const index = results.value.findIndex(note => note.id === removed.id)
  deleting.value = null
  notes.value = notes.value.filter(note => note.id !== removed.id)
  announcement.value = 'Note deleted'
  await focusNear(removed.id, index)
}

async function closeDialog() {
  const closed = deleting.value
  deleting.value = null
  if (!staleAfterConflict.value || !closed) return
  // Reloading replaces the rows, including the Delete that opened the dialog, so focus returns after loading.
  staleAfterConflict.value = false
  const index = results.value.findIndex(note => note.id === closed.id)
  await load()
  if (!error.value) await focusNear(closed.id, index)
}

onMounted(async () => {
  // The edit page reports a deletion it made before returning here.
  const notice = router.options.history.state?.notice
  await load()
  if (notice === 'Note deleted') announcement.value = notice
})
</script>

<template>
  <div class="library-actions">
    <RouterLink :to="{ name: 'decks' }">Manage decks</RouterLink>
    <LibraryLinks
      v-if="services?.linking && notes.length"
      :service="services.linking"
      :count="notes.length"
      @conflicts="grammarConflicts = $event"
      @linked="linkedWords = $event"
    />
  </div>
  <p
    class="visually-hidden"
    role="status"
  >
    {{ announcement }}
  </p>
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
      @click="retry"
    >
      Try again
    </button>
  </div>
  <template v-else>
    <div
      v-if="notes.length"
      class="filters"
      role="search"
      aria-label="Library"
    >
      <label class="search-filter">
        <span class="visually-hidden">Search notes</span>
        <AppIcon name="search" />
        <input
          ref="search"
          v-model="filters.text"
          type="search"
          placeholder="Text, meaning, context or source"
        >
      </label>
      <label>
        <span class="visually-hidden">Deck</span>
        <select v-model="filters.deckId">
          <option value="">All decks</option>
          <option
            v-for="deck in decks.values()"
            :key="deck.id"
            :value="deck.id"
          >
            {{ deck.name }}
          </option>
        </select>
      </label>
      <label>
        <span class="visually-hidden">Note tag</span>
        <select v-model="filters.tag">
          <option value="">All tags</option>
          <option
            v-for="tag in tags"
            :key="tag"
            :value="tag"
          >
            {{ tag }}
          </option>
        </select>
      </label>
      <label>
        <span class="visually-hidden">Target language</span>
        <select v-model="filters.language">
          <option value="">All languages</option>
          <option
            v-for="code in languages"
            :key="code"
            :value="code"
          >
            {{ languageName(code) ?? code }}
          </option>
        </select>
      </label>
      <button
        type="button"
        class="clear-filters"
        aria-label="Clear filters"
        title="Clear filters"
        :disabled="!hasFilters"
        @click="clearFilters"
      >
        <AppIcon name="clear" />
      </button>
    </div>
    <p
      ref="countLine"
      role="status"
      class="muted"
      tabindex="-1"
    >
      {{ countText }}
    </p>
    <ul
      v-if="results.length"
      ref="list"
      class="note-list"
      aria-label="Notes"
    >
      <li
        v-for="note in results"
        :key="note.id"
        class="note-row"
      >
        <div class="note-text">
          <p
            class="note-target-text"
            :lang="decks.get(note.deckId)?.targetLanguageCode"
          >
            {{ note.targetText }}
          </p>
          <p class="muted note-meta">
            <span :lang="decks.get(note.deckId)?.baseLanguageCode">{{ note.meaning }}</span>
          </p>
          <p
            class="muted note-lexeme"
          >
            <template v-if="linkedWords.has(note.id)">
              <span
                role="img"
                aria-label="Linked word"
              ><AppIcon name="link" /></span>
              <span :lang="decks.get(note.deckId)?.targetLanguageCode">{{ linkedWords.get(note.id)?.lemma }}</span>{{ linkedWords.get(note.id)?.details }} ·
            </template>
            {{ cardsFor(note) }}
          </p>
          <p
            v-if="grammarConflicts.has(note.id)"
            class="grammar-warning"
          >
            Check grammar
          </p>
        </div>
        <RouterLink
          class="row-action"
          data-edit
          :to="{ name: 'note-edit', params: { noteId: note.id } }"
          :aria-label="`Edit ${note.targetText}`"
        >
          <AppIcon name="edit" />
        </RouterLink>
        <button
          type="button"
          class="row-action danger"
          :data-delete="note.id"
          :aria-label="`Delete ${note.targetText}`"
          @click="deleting = note"
        >
          <AppIcon name="trash" />
        </button>
      </li>
    </ul>
  </template>
  <DeleteNoteDialog
    :note="deleting"
    :deck="deleting ? decks.get(deleting.deckId) : undefined"
    :card-count="deleting ? (cardCounts.get(deleting.id) ?? 0) : 0"
    :services="services"
    @deleted="deleted"
    @deleting="deletionPending = $event"
    @conflict="staleAfterConflict = true"
    @cancel="closeDialog"
  />
</template>

<style scoped>
.library-actions { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2) var(--space-4); }
.filters {
  display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); margin-top: var(--space-3);
}
.filters label { flex: 1 1 9rem; min-width: 0; }
.filters .search-filter { flex: 1 1 100%; display: flex; align-items: center; gap: var(--space-2); }
.filters :is(input, select) { width: 100%; min-width: 0; font-weight: 400; }
.clear-filters { min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; }
.note-list { list-style: none; padding: 0; display: flex; flex-direction: column; }
.note-list > li { margin: 0; }
.note-row {
  display: flex; align-items: center; gap: var(--space-1);
  padding: var(--space-2) 0;
  border-bottom: 1px solid var(--color-line);
}
.note-text { flex: 1; min-width: 0; }
.note-text > p + p { margin: 0; }
.note-target-text { font-size: var(--text-lg); line-height: 1.25; overflow-wrap: anywhere; }
.note-meta, .note-lexeme { overflow-wrap: anywhere; }
.note-lexeme .icon { vertical-align: middle; }
.grammar-warning { font-size: var(--text-sm); color: var(--color-caution); }
.row-action {
  display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; padding: 0;
  border: 0; background: none; color: var(--color-ink); font-size: var(--text-sm); font-weight: 600; text-decoration: none;
}
.row-action.danger { color: var(--color-danger); }
.muted:focus { outline: none; }
</style>
