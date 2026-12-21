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
  <div role="status">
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
    <p>{{ index + 1 }} of {{ queue.length }}</p>
    <h2>{{ current.note.targetText }} · {{ current.note.meaning }}</h2>
    <WordChoices
      :key="current.note.id"
      ref="choices"
      :choices="current.check!.candidates!"
      :pending="pending"
      @link="decide('link', $event)"
    >
      <button
        type="button"
        @click="decide('decline')"
      >
        Not this word
      </button>
      <button
        type="button"
        @click="skip"
      >
        Skip
      </button>
    </WordChoices>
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
  <RouterLink :to="{ name: 'library' }">Back to Library</RouterLink>
</template>

<style scoped>
h2, li { overflow-wrap: anywhere; }
</style>
