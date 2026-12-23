<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { languageName } from '../../core/model'
import { describe, stateLabel, useWords, type Linking } from './linking'
import WordChoices from './WordChoices.vue'

const props = defineProps<{ service: Linking, noteId: string, target: string }>()
const emit = defineEmits<{ saving: [value: boolean] }>()
const { words, load, save, pending, failed, error } = useWords(props.service)
const word = computed(() => words.value.find(item => item.note.id === props.noteId && item.note.targetText === props.target))
const decision = computed(() => word.value?.decision)
const linked = computed(() => decision.value?.type === 'noteLinked' ? decision.value.lexemeId : undefined)
const matches = computed(() => word.value?.check?.candidates ?? [])
const editing = ref(false)
const notice = ref('')
const heading = ref<HTMLElement>()
const choices = ref<InstanceType<typeof WordChoices>>()
const change = ref<HTMLButtonElement>()
const removed = computed(() => word.value?.warning === 'removed' && matches.value.length > 0)

watch(() => props.target, () => {
  editing.value = false
  notice.value = error.value = ''
  void load()
}, { immediate: true })

async function toggle(open: boolean) {
  editing.value = open
  error.value = notice.value = ''
  await nextTick()
  if (open) choices.value?.focus()
  else change.value?.focus()
}

async function decide(action: 'link' | 'unlink', id?: string) {
  if (!word.value || pending.value) return
  if (id && linked.value === id) return toggle(false)
  notice.value = ''
  emit('saving', true)
  const result = await save(word.value, action, id)
  emit('saving', false)
  if (result) {
    editing.value = false
    if (result !== 'conflict') {
      notice.value = action === 'unlink' ? 'Unlinked.' : 'Linked.'
      await load()
    }
  }
  await nextTick()
  if (!result && choices.value) choices.value.focus()
  else heading.value?.focus()
}
</script>

<template>
  <section
    v-if="failed || error || (word && (!word.available || word.check))"
    class="panel"
  >
    <h2
      ref="heading"
      tabindex="-1"
    >
      Lexeme link
    </h2>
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
    </p>
    <template v-if="word && !failed">
      <p v-if="!word.available">
        {{ stateLabel(word) }}
      </p>
      <p v-if="removed">
        The lexicon now has {{ describe(matches[0]!) }}.
      </p>
      <WordChoices
        v-if="matches.length && (editing || word.available)"
        ref="choices"
        :choices="matches"
        :current="linked"
        :pending="pending"
        @link="decide('link', $event)"
      >
        <button
          v-if="editing"
          type="button"
          @click="toggle(false)"
        >
          Cancel change
        </button>
      </WordChoices>
      <template v-else>
        <p v-if="word.check && !word.check.candidateIds.length">
          No match in the {{ languageName(word.language) }} lexicon {{ word.check.version }}
        </p>
        <div
          v-if="!word.available"
          class="form-actions"
        >
          <button
            ref="change"
            type="button"
            :disabled="pending || !matches.length"
            @click="toggle(true)"
          >
            {{ linked ? (removed ? 'Change link' : 'Change') : 'Find a word' }}
          </button>
          <button
            v-if="linked"
            type="button"
            :disabled="pending"
            @click="decide('unlink')"
          >
            Unlink
          </button>
        </div>
      </template>
    </template>
  </section>
</template>
