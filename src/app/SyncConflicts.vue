<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import type { Note } from '../core/model'
import type { MergeChoices, NoteConflict } from '../core/sync'
import { applyNoteInput } from '../modules/note-edit'
import { describeSettingValue, settingNames } from '../modules/restore'
import type { SyncQuestion } from './sync'
import { formatTime } from './syncMessages'
import SyncNoteVersions, { draftOf, sameDraft, type NoteDraft, type NoteProblem } from './SyncNoteVersions.vue'

/** Every decision that the devices need before they can sync. Writes nothing itself. */
const props = defineProps<{ question: SyncQuestion; saving: boolean }>()
const emit = defineEmits<{ cancel: []; save: [MergeChoices] }>()
const form = ref<HTMLFormElement>()
/** The chosen option for each setting. */
const chosen = ref<Record<string, string | undefined>>({})
const drafts = ref<Record<string, NoteDraft>>({})
const missing = ref(new Set<string>())
const noteProblems = ref<Record<string, NoteProblem>>({})

/** True for text that no version holds, so closing would lose it. */
function typed({ noteId, versions }: NoteConflict): boolean {
  const draft = drafts.value[noteId]
  return !!draft && !versions.some(({ note }) => sameDraft(draftOf(note), draft))
}

watch(() => props.question, (question, previous) => {
  const next: Record<string, NoteDraft> = {}
  for (const { noteId, versions } of question.notes) {
    // Replay shows the last version this device holds.
    const here = versions.filter(({ sources }) => sources.includes(0))
    const before = previous?.notes.find(note => note.noteId === noteId)
    const draft = drafts.value[noteId]
    // Another version can arrive while the person is typing. Everything in the draft is still possible.
    next[noteId] = draft && before && typed(before) ? draft : draftOf((here[here.length - 1] ?? versions[0]!).note)
  }
  drafts.value = next
  for (const { key, options } of question.conflicts) {
    if (!options.some(option => option.id === chosen.value[key])) chosen.value[key] = undefined
  }
  missing.value = new Set()
  noteProblems.value = {}
}, { immediate: true })

/** The agreed note, or what the person has to correct first. */
function agree({ versions, decks }: NoteConflict, draft: NoteDraft): { note: Note } | { problem: NoteProblem } {
  if (!draft.targetText.trim()) return { problem: { field: 'targetText', text: 'Enter target text.' } }
  if (!draft.meaning.trim()) return { problem: { field: 'meaning', text: 'Enter a meaning.' } }
  // Text that matches a version keeps the way that version was written.
  const original = (versions.find(({ note }) => note.targetText === draft.targetText.trim()) ?? versions[0]!).note
  try {
    return { note: applyNoteInput(original, { ...draft, grammar: draft.grammar }, decks[0]!.targetLanguageCode).edited }
  } catch (cause) {
    return { problem: { field: 'targetText', text: cause instanceof Error ? cause.message : String(cause) } }
  }
}

async function save() {
  if (props.saving) return
  const { basis, conflicts, notes } = props.question
  missing.value = new Set(conflicts.filter(({ key }) => !chosen.value[key]).map(({ key }) => key))
  const agreed: Note[] = []
  const problems: Record<string, NoteProblem> = {}
  for (const conflict of notes) {
    const result = agree(conflict, drafts.value[conflict.noteId]!)
    if ('note' in result) agreed.push(result.note)
    else problems[conflict.noteId] = result.problem
  }
  noteProblems.value = problems
  if (missing.value.size || agreed.length < notes.length) {
    await nextTick()
    form.value?.querySelector<HTMLElement>('[data-missing] input, [aria-invalid="true"]')?.focus()
    return
  }
  emit('save', { basis, optionIds: conflicts.map(({ key }) => chosen.value[key]!), notes: agreed })
}

const losesEdits = () => !props.saving && props.question.notes.some(typed)
onBeforeRouteLeave(() => !losesEdits() || window.confirm('Discard your edited note?'))
function beforeUnload(event: BeforeUnloadEvent) {
  if (!losesEdits()) return
  event.preventDefault()
  event.returnValue = ''
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
</script>

<template>
  <form
    ref="form"
    novalidate
    @submit.prevent="save"
  >
    <fieldset
      v-for="{ key, options } in question.conflicts"
      :key="key"
      class="form-panel conflict"
      :disabled="saving"
      :data-missing="missing.has(key) || undefined"
      :aria-describedby="missing.has(key) ? `sync-${key}-problem` : undefined"
    >
      <legend>{{ settingNames[key] }} · Choose one to keep</legend>
      <label
        v-for="option in options"
        :key="option.id"
        class="check-choice"
      >
        <input
          v-model="chosen[key]"
          type="radio"
          :name="`sync-${key}`"
          :value="option.id"
        >
        <span>{{ describeSettingValue(option.value) }} · {{ option.reportedAt ? formatTime(option.reportedAt) : 'Time unknown' }}</span>
      </label>
      <p
        v-if="missing.has(key)"
        :id="`sync-${key}-problem`"
        role="alert"
        class="field-error"
      >
        Choose one to keep.
      </p>
    </fieldset>
    <fieldset
      v-for="conflict in question.notes"
      :key="conflict.noteId"
      class="form-panel note-fields conflict"
      :disabled="saving"
      :aria-label="`Note “${conflict.versions[0]!.note.targetText}”`"
    >
      <SyncNoteVersions
        v-model="drafts[conflict.noteId]!"
        :conflict="conflict"
        :problem="noteProblems[conflict.noteId]"
      />
    </fieldset>
    <div class="form-actions">
      <button
        type="button"
        @click="emit('cancel')"
      >
        Cancel
      </button>
      <button
        type="submit"
        class="button-primary"
        :aria-disabled="saving"
      >
        Save and sync
      </button>
    </div>
  </form>
</template>

<style scoped>
form { display: grid; gap: var(--space-5); }
form[hidden] { display: none; }
.conflict { padding: 0; border: 0; background: none; }
</style>
