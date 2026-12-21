<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import type { Deck, Note } from '../../core/model'
import { reportError } from '../../shared/reportError'
import { LibraryLinks } from '../lexicon'
import { DeleteNoteDialog } from '../note-edit'
import type { NoteEditServices } from '../note-edit'

const props = defineProps<{ services: NoteEditServices | null }>()
const router = useRouter()
const decks = shallowRef(new Map<string, Deck>())
const notes = shallowRef<readonly Note[]>([])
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
const countText = computed(() => `${notes.value.length} ${notes.value.length === 1 ? 'note' : 'notes'}`)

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
  const index = notes.value.findIndex(note => note.id === removed.id)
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
  const index = notes.value.findIndex(note => note.id === closed.id)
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
  <RouterLink :to="{ name: 'decks' }">Manage decks</RouterLink>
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
    <p
      ref="countLine"
      class="muted"
      tabindex="-1"
    >
      {{ notes.length === 0 ? 'No notes yet.' : countText }}
    </p>
    <LibraryLinks
      v-if="services?.linking && notes.length"
      :service="services.linking"
      :count="notes.length"
    />
    <ul
      v-if="notes.length"
      ref="list"
      class="note-list"
      aria-label="Notes"
    >
      <li
        v-for="note in notes"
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
            <span :lang="decks.get(note.deckId)?.baseLanguageCode">{{ note.meaning }}</span> · {{ cardsFor(note) }}
          </p>
        </div>
        <RouterLink
          class="row-action"
          data-edit
          :to="{ name: 'note-edit', params: { noteId: note.id } }"
          :aria-label="`Edit ${note.targetText}`"
        >
          Edit
        </RouterLink>
        <button
          type="button"
          class="row-action danger"
          :data-delete="note.id"
          :aria-label="`Delete ${note.targetText}`"
          @click="deleting = note"
        >
          Delete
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
.note-list { list-style: none; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); }
.note-list > li { margin: 0; }
.note-row {
  display: flex; align-items: center; gap: var(--space-1);
  padding: var(--space-3) var(--space-2) var(--space-3) var(--space-4);
  background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius-md);
}
.note-text { flex: 1; min-width: 0; }
.note-text > p + p { margin: 0; }
.note-target-text { font-size: var(--text-lg); line-height: 1.25; overflow-wrap: anywhere; }
.note-meta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row-action {
  display: inline-flex; align-items: center; min-height: 44px; padding: 0 var(--space-2);
  border: 0; background: none; color: var(--color-ink); font-size: var(--text-sm); font-weight: 600; text-decoration: none;
}
.row-action.danger { color: var(--color-danger); }
.muted:focus { outline: none; }
</style>
