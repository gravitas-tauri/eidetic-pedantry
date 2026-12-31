<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { languageName, type Deck, type Note } from '../../core/model'
import { reportError } from '../../shared/reportError'
import NoteSummary from './NoteSummary.vue'
import ListRow from '../../shared/ui/ListRow.vue'
import AddNotes from '../../shared/ui/AddNotes.vue'
import { headerActionTarget, pageHeaderKey } from '../../shared/ui/pageHeader'
import AppIcon from '../../shared/ui/AppIcon.vue'
import { LibraryLinks } from '../lexicon'
import type { NoteEditServices } from '../note-edit'
import { filterNotes } from './filterNotes'

const header = inject(pageHeaderKey, null)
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
const countLine = ref<HTMLElement | null>(null)
const search = ref<HTMLInputElement | null>(null)
const emptyFilters = { text: '', deckId: '', tag: '', language: '' }
const filters = ref({ ...emptyFilters })
const previous = router.options.history.state?.filters
if (previous && typeof previous === 'object') {
  for (const key of Object.keys(emptyFilters) as (keyof typeof emptyFilters)[]) {
    const value = Reflect.get(previous, key)
    if (typeof value === 'string') filters.value[key] = value
  }
}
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

onMounted(async () => {
  // The edit page reports a deletion it made before returning here.
  const notice = router.options.history.state?.notice
  await load()
  if (notice === 'Note deleted') {
    announcement.value = notice
    await nextTick()
    countLine.value?.focus()
  }
})
</script>

<template>
  <Teleport
    v-if="header && services"
    defer
    :to="headerActionTarget"
  >
    <AddNotes />
  </Teleport>
  <div class="rows">
    <ListRow
      title="Decks"
      cue="page"
      :detail="loading || error ? undefined : decks.size + (decks.size === 1 ? ' deck' : ' decks')"
      :to="{ name: 'decks' }"
    />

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
      class="note-list"
      aria-label="Notes"
    >
      <li
        v-for="note in results"
        :key="note.id"
        class="note-row"
      >
        <RouterLink
          class="note-link"
          data-edit
          :to="{ name: 'note-edit', params: { noteId: note.id }, state: { filters: { ...filters } } }"
        >
          <NoteSummary
            :note="note"
            :deck="decks.get(note.deckId)"
            :count="cardCounts.get(note.id) ?? 0"
            :linked="linkedWords.get(note.id)"
            :conflict="grammarConflicts.has(note.id)"
          />
        </RouterLink>
      </li>
    </ul>
  </template>
</template>

<style scoped>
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
.note-link { display: block; width: 100%; color: inherit; text-decoration: none; min-height: 44px; }
</style>
