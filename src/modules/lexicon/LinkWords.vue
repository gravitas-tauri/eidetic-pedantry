<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { stateLabel, useWords, type Linking, type Word } from './linking'
import WordChoices from './WordChoices.vue'

const props = defineProps<{ service: Linking }>()
const { suggestions, flagged, pending, failed, loading, error, load, save } = useWords(props.service, false)
const queue = shallowRef<Word[]>([])
const index = ref(0)
const current = computed(() => queue.value[index.value])
const linked = ref(0)
const skipped = ref(0)
const declined = ref(0)
const previous = shallowRef<Word>()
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
watch([refreshNeeded, loading, pending, current], async () => {
  if (!refreshNeeded.value || loading.value || pending.value || current.value) return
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

function skip() {
  if (pending.value || !current.value) return
  previous.value = undefined
  error.value = notice.value = ''
  skipped.value++
  index.value++
  void focus()
}

async function decide(action: 'link' | 'decline' | 'unlink', id?: string) {
  const word = action === 'unlink' ? previous.value : current.value
  if (!word || pending.value) return
  const result = await save(word, action, id)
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
  if (action === 'unlink') {
    if (word.decision?.type === 'noteLinked') linked.value--
    else declined.value--
    index.value--
    queue.value[index.value] = { ...word, decision: result }
    previous.value = undefined
    notice.value = 'Undone'
  } else {
    previous.value = { ...word, decision: result }
    index.value++
    if (action === 'link') {
      linked.value++
      const lemma = word.check?.candidates?.find(item => item.id === id)?.lemma
      notice.value = 'Linked ' + word.note.targetText + ' to ' + lemma + '.'
    } else {
      declined.value++
      notice.value = "Won't suggest a link for " + word.note.targetText + ' again.'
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
    Could not load the French lexicon. <button
      type="button"
      @click="start()"
    >
      Retry
    </button>
  </p>
  <p
    v-if="error"
    role="alert"
  >
    {{ error }}
  </p>
  <div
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
  <template v-if="current">
    <header class="note-heading">
      <div>
        <h2>{{ current.note.targetText }}</h2>
        <p class="muted">
          {{ current.note.meaning }}
        </p>
      </div>
      <span class="muted">{{ index + 1 }} of {{ queue.length }}</span>
    </header>
    <WordChoices
      :key="current.note.id"
      ref="choices"
      :choices="current.check!.candidates!"
      :pending="pending"
      @link="decide('link', $event)"
    >
      <button
        type="button"
        @click="skip"
      >
        Skip for now
      </button>
    </WordChoices>
    <button
      type="button"
      class="stop-suggestions"
      :disabled="pending"
      @click="decide('decline')"
    >
      Stop suggesting links for this note
    </button>
  </template>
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
        v-for="word in flagged"
        :key="word.note.id"
      >
        <RouterLink :to="{ name: 'note-edit', params: { noteId: word.note.id } }">{{ word.note.targetText }} · {{ word.note.meaning }}</RouterLink>
        {{ stateLabel(word) }}
      </li>
    </ul>
  </section>
  <p class="return">
    <RouterLink :to="{ name: 'library' }">Back to Library</RouterLink>
  </p>
</template>

<style scoped>
li, .note-heading { overflow-wrap: anywhere; }
.note-heading { display: flex; justify-content: space-between; gap: var(--space-3); align-items: baseline; }
.note-heading h2 { font-size: var(--text-xl); }
.note-heading span { white-space: nowrap; font-size: var(--text-sm); }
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
