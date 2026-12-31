<script setup lang="ts">
import { nextTick, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import type { NoteGrammar } from '../../core/grammar'
import { automaticMatch } from '../../core/lexicon/decision'
import { languagePack } from '../../core/lexicon'
import { stateLabel, useWords, type Linking, type Word } from './linking'
import WordChoices from './WordChoices.vue'

const props = defineProps<{ service: Linking }>()
const { review, unchecked, failed, loading, error, load, save } = useWords(props.service)
const previous = shallowRef<{ before: Word, after: Word, editOnly: boolean }>()
const notice = ref('')
const busy = ref(false)
const list = ref<HTMLElement>()
const end = ref<HTMLElement>()
onBeforeRouteLeave(() => !busy.value)
void load()

function reason(word: Word) {
  if (!word.available) return stateLabel(word)
  const match = automaticMatch(languagePack(word.language)!, word.note.targetText, word.note.grammar, word.check?.candidates ?? [])
  if (match.kind === 'conflict') return 'No match fits the grammar hints.'
  return word.decision ? 'Previously unlinked.' : 'Several lexemes match.'
}

async function decide(word: Word, action: 'link' | 'unlink' | 'undo' | 'hint', id?: string, hints?: NoteGrammar) {
  if (busy.value) return
  busy.value = true
  const undo = action === 'undo' ? previous.value : undefined
  const index = review.value.indexOf(word)
  const next = review.value[index + 1]?.note.id
  const result = await save(word, action === 'undo' ? 'unlink' : action, id, undo?.before, hints, undo?.editOnly)
  if (result === 'conflict') {
    previous.value = undefined
    notice.value = ''
  } else if (result) {
    previous.value = undo ? undefined : { before: word, after: { ...word, note: result.note, decision: result.event }, editOnly: result.editOnly }
    notice.value = undo ? 'Undone.' : action === 'hint' ? 'Hint deleted.' : id ? 'Linked.' : 'Unlinked.'
    await load()
  }
  busy.value = false
  await nextTick()
  focusRow(undo || !result ? word.note.id : next)
}

function focusRow(noteId?: string) {
  const rows = [...list.value?.querySelectorAll<HTMLElement>('article') ?? []]
  const target = rows.find(row => row.dataset.id === noteId) ?? rows[0]
  const focus = target?.querySelector<HTMLElement>('button') ?? end.value
  focus?.focus()
}

watch(review, async () => {
  const active = document.activeElement
  if (busy.value || !active || !list.value?.contains(active)) return
  const row = active.closest('article')
  if (!row) return
  await nextTick()
  if (!active.isConnected && document.activeElement === document.body) focusRow(row.dataset.id)
})
</script>

<template>
  <p v-if="loading">
    Loading…
  </p>
  <p
    v-if="failed"
    role="alert"
  >
    Could not load links. <button
      type="button"
      @click="load"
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
  <p role="status">
    {{ notice }}
    <button
      v-if="previous"
      type="button"
      :disabled="busy"
      @click="decide(previous.after, 'undo')"
    >
      Undo
    </button>
  </p>
  <section
    v-if="!loading && !failed"
    ref="list"
  >
    <p
      ref="end"
      tabindex="-1"
      role="status"
    >
      {{ review.length ? review.length + (review.length === 1 ? ' note' : ' notes') : 'All caught up' }}
    </p>
    <p v-if="unchecked">
      {{ unchecked }} not yet checked.
      <button
        type="button"
        :disabled="busy || service.background.busy"
        @click="service.background.check()"
      >
        Retry
      </button>
    </p>
    <article
      v-for="word in review"
      :key="word.note.id"
      :data-id="word.note.id"
      class="panel"
    >
      <h2 :lang="word.language">
        {{ word.note.targetText }}
      </h2>
      <p>{{ word.note.meaning }}</p>
      <p class="muted">
        {{ reason(word) }}
      </p>
      <WordChoices
        :language="word.language"
        :text="word.note.targetText"
        :grammar="word.note.grammar"
        :hints="word.note.grammar"
        :choices="word.check?.candidates ?? []"
        :pending="busy"
        @choose="decide(word, 'link', $event)"
        @remove="decide(word, 'hint', undefined, $event)"
      />
      <button
        v-if="!word.available"
        type="button"
        :disabled="busy"
        @click="decide(word, 'unlink')"
      >
        Clear choice
      </button>
    </article>
  </section>
</template>

<style scoped>
article { overflow-wrap: anywhere; margin-block: var(--space-3); }
</style>
