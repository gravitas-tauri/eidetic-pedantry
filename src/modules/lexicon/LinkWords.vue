<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { stateLabel, useWords, type Linking, type Word } from './linking'
import WordChoices from './WordChoices.vue'

const router = useRouter()
const props = defineProps<{ service: Linking }>()
const { suggestions, flagged, pending, failed, loading, error, load, save } = useWords(props.service, false)
const queue = shallowRef<Word[]>([])
const index = ref(0)
const current = computed(() => queue.value[index.value])
const reviewIndex = ref<number>()
const review = computed(() => reviewIndex.value === undefined ? undefined : flagged.value[reviewIndex.value])
const alternatives = computed(() => {
  const decision = review.value?.decision
  const currentId = decision?.type === 'noteLinked' ? decision.lexemeId : undefined
  return review.value?.check?.candidates?.filter(candidate => candidate.id !== currentId) ?? []
})
const linked = ref(0)
const skipped = ref(0)
const skippedIds = new Set<string>()
const declined = ref(0)
const previous = shallowRef<{ before: Word, after: Word, flagged: boolean }>()
const notice = ref('')
const choices = ref<InstanceType<typeof WordChoices>>()
const end = ref<HTMLElement>()
const undoButton = ref<HTMLButtonElement>()
onBeforeRouteLeave(() => !pending.value)

async function focus() {
  await nextTick()
  if (choices.value) choices.value.focus()
  else end.value?.focus()
}

async function start(reload = true) {
  if (reload) await load()
  skippedIds.clear()
  queue.value = failed.value ? [] : suggestions.value
  index.value = linked.value = skipped.value = declined.value = 0
  previous.value = undefined
  await focus()
}
void start()

const refreshNeeded = ref(false)
watch(() => props.service.background.busy, busy => {
  if (!busy) refreshNeeded.value = true
})

// Wait for the current batch to finish so a check cannot replace a choice or
// disturb focus. Keep the processed prefix for Skip, progress and Undo.
watch([refreshNeeded, loading, pending, current, review], async () => {
  if (!refreshNeeded.value || loading.value || pending.value || current.value || review.value) return
  refreshNeeded.value = false
  await load()
  if (failed.value) return
  const seen = new Set(queue.value.map(word => word.note.id))
  const additions = suggestions.value.filter(word => !seen.has(word.note.id))
  if (!additions.length) return
  const finished = !current.value
  queue.value = [...queue.value, ...additions]
  if (finished && !pending.value) await focus()
})

function showReview(position?: number) {
  if (pending.value) return
  error.value = ''
  reviewIndex.value = position
}

async function updateReview(id?: string) {
  const word = review.value
  if (!word || pending.value) return
  if (id && word.decision?.type === 'noteLinked' && word.decision.lexemeId === id) return showReview()
  const result = await save(word, id ? 'link' : 'unlink', id)
  if (!result) return
  reviewIndex.value = undefined
  if (result !== 'conflict') {
    previous.value = { before: word, after: { ...word, note: result.note, decision: result.event }, flagged: true }
    notice.value = id ? 'Linked.' : 'Unlinked.'
    await load()
  }
  await nextTick()
  end.value?.focus()
}

function back() {
  if (pending.value || previous.value || !index.value) return
  skippedIds.delete(queue.value[index.value - 1]!.note.id)
  skipped.value--
  index.value--
  notice.value = error.value = ''
  void focus()
}

function skip() {
  if (pending.value || !current.value) return
  previous.value = undefined
  error.value = notice.value = ''
  skippedIds.add(current.value.note.id)
  skipped.value++
  index.value++
  void focus()
}

async function decide(action: 'link' | 'decline' | 'unlink', id?: string) {
  const undo = action === 'unlink' ? previous.value : undefined
  const word = undo ? undo.after : current.value
  if (!word || pending.value) return
  const result = await save(word, action, id, undo?.before)
  if (!result) {
    await nextTick()
    if (action === 'unlink') undoButton.value?.focus()
    else choices.value?.focus()
    return
  }
  if (result === 'conflict') {
    notice.value = ''
    await start(false)
    return
  }
  if (undo?.flagged) {
    previous.value = undefined
    notice.value = 'Undone'
    await load()
  } else if (action === 'unlink') {
    if (word.decision?.type === 'noteLinked') linked.value--
    else declined.value--
    index.value--
    queue.value[index.value] = { ...word, note: result.note, decision: result.event }
    previous.value = undefined
    notice.value = 'Undone'
  } else {
    previous.value = { before: word, after: { ...word, note: result.note, decision: result.event }, flagged: false }
    index.value++
    if (action === 'link') {
      linked.value++
      const lemma = word.check?.candidates?.find(item => item.id === id)?.lemma
      notice.value = 'Linked ' + word.note.targetText + ' to ' + lemma + '.'
    } else {
      declined.value++
      notice.value = 'Left unlinked.'
    }
  }
  await focus()
}
</script>

<template>
  <p
    v-if="loading"
    role="status"
  >
    Loading words…
  </p>
  <p
    v-if="failed"
    role="alert"
  >
    Could not load the lexicon. <button
      type="button"
      @click="start()"
    >
      Retry
    </button>
  </p>
  <p
    v-if="error && !current"
    role="alert"
  >
    {{ error }}
  </p>
  <div
    v-if="!current"
    class="decision"
    role="status"
  >
    {{ notice }}
    <button
      v-if="previous"
      ref="undoButton"
      type="button"
      :disabled="pending"
      @click="decide('unlink')"
    >
      Undo
    </button>
  </div>
  <WordChoices
    v-if="current"
    :key="current.note.id"
    ref="choices"
    :title="current.note.targetText"
    :meaning="current.note.meaning"
    :language="current.language"
    :grammar="current.note.grammar"
    :choices="current.check!.candidates!"
    :pending="pending"
    @link="decide('link', $event)"
    @cancel="router.push({ name: 'library' })"
  >
    <template #header>
      <div class="decision">
        <span>{{ index + 1 }} of {{ queue.length }}</span>
        <RouterLink :to="{ name: 'library' }">Back to Library</RouterLink>
      </div>
      <p
        v-if="error"
        role="alert"
      >
        {{ error }}
      </p>
      <div
        v-if="notice"
        class="decision"
        role="status"
      >
        {{ notice }}
        <button
          v-if="previous"
          ref="undoButton"
          type="button"
          :disabled="pending"
          @click="decide('unlink')"
        >
          Undo
        </button>
      </div>
    </template>
    <template #default>
      <button
        type="button"
        :disabled="!index || !skippedIds.has(queue[index - 1]!.note.id)"
        @click="back"
      >
        Previous
      </button>
      <button
        type="button"
        @click="skip"
      >
        Next
      </button>
    </template>
    <template #footer>
      <button
        type="button"
        class="stop-suggestions"
        :disabled="pending"
        @click="decide('decline')"
      >
        Leave unlinked
      </button>
    </template>
  </WordChoices>
  <p
    v-else-if="!loading && !failed && (queue.length || !flagged.length)"
    ref="end"
    tabindex="-1"
  >
    <template v-if="queue.length">
      All notes checked. {{ linked }} linked, {{ skipped }} skipped{{ declined ? ', ' + declined + ' declined' : '' }}.
    </template>
    <template v-else>
      No notes to link.
    </template>
  </p>
  <section v-if="flagged.length">
    <h2
      :ref="queue.length ? undefined : 'end'"
      tabindex="-1"
    >
      Check links
    </h2>
    <ul>
      <li
        v-for="(word, position) in flagged"
        :key="word.note.id"
      >
        <button
          type="button"
          @click="showReview(position)"
        >
          {{ word.note.targetText }} · {{ word.note.meaning }}
        </button>
        <p class="muted">
          {{ stateLabel(word) }}
        </p>
      </li>
    </ul>
  </section>
  <WordChoices
    v-if="review && reviewIndex !== undefined && !current"
    :key="review.note.id"
    :title="review.note.targetText"
    :meaning="review.note.meaning"
    :language="review.language"
    :grammar="review.note.grammar"
    :choices="alternatives"
    :pending="pending"
    @link="updateReview"
    @cancel="showReview()"
  >
    <template #header>
      <div class="decision">
        <span>{{ reviewIndex + 1 }} of {{ flagged.length }}</span>
        <button
          type="button"
          :disabled="pending"
          @click="showReview()"
        >
          Close
        </button>
      </div>
      <p
        v-if="error"
        role="alert"
      >
        {{ error }}
      </p>
    </template>
    <template #description>
      <p class="review-description">
        {{ stateLabel(review) }}
      </p>
    </template>
    <template #default>
      <button
        type="button"
        class="button-danger-quiet"
        @click="updateReview()"
      >
        Unlink
      </button>
    </template>
    <template #footer>
      <div class="decision review-navigation">
        <button
          type="button"
          :disabled="pending || !reviewIndex"
          @click="showReview(reviewIndex - 1)"
        >
          Previous
        </button>
        <RouterLink :to="{ name: 'note-edit', params: { noteId: review.note.id } }">Edit note</RouterLink>
        <button
          type="button"
          :disabled="pending || reviewIndex + 1 === flagged.length"
          @click="showReview(reviewIndex + 1)"
        >
          Next
        </button>
      </div>
    </template>
  </WordChoices>
  <p
    v-if="!current"
    class="return"
  >
    <RouterLink :to="{ name: 'library' }">Back to Library</RouterLink>
  </p>
</template>

<style scoped>
.review-description, .review-navigation { margin-top: var(--space-3); }
.review-navigation { flex-wrap: wrap; }
.review-navigation button { padding-inline: var(--space-3); }
ul { list-style: none; padding: 0; }
li { overflow-wrap: anywhere; padding-block: var(--space-3); border-bottom: 1px solid var(--color-line); }
li button { padding: 0; border: 0; background: none; text-align: left; text-decoration: underline; }

.decision:empty { display: none; }
.decision:not(:empty) { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); overflow-wrap: anywhere; }
.decision button { margin: 0; }
.stop-suggestions {
  width: 100%; margin-top: var(--space-1); padding: var(--space-2);
  background: transparent; border: 0; color: var(--color-ink-muted);
  font-size: var(--text-sm); text-decoration: underline; text-underline-offset: 3px;
}
.return { margin-top: var(--space-5); }
</style>
