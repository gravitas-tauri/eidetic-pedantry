<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { reportError } from '../../shared/reportError'
import { StaleNoteError } from '../../core/storage'
import { countCards, loadNote, saveNote } from './index'
import DeleteNoteDialog from './DeleteNoteDialog.vue'
import type { NoteEditInput, NoteEditServices, NoteSnapshot } from './index'

const props = defineProps<{ services: NoteEditServices | null }>()
const route = useRoute()
const router = useRouter()
const baseline = ref<NoteSnapshot | null>(null)
const draft = reactive<NoteEditInput>({ front: '', back: '', context: '', source: '' })
const loading = ref(false)
const busy = ref(false)
const deleting = ref(false)
const deleted = ref(false)
const confirmingDelete = ref(false)
const cardCount = ref(0)
const reloadButton = ref<HTMLButtonElement | null>(null)
const missing = ref(false)
const error = ref<string | null>(null)
const conflict = ref(false)
const attempted = ref(false)
const saved = ref(false)
const dirty = computed(() => !!baseline.value && (draft.front !== baseline.value.front || draft.back !== baseline.value.back || draft.context !== (baseline.value.context ?? '') || draft.source !== (baseline.value.source ?? '')))
const frontInvalid = computed(() => attempted.value && !draft.front.trim())
const backInvalid = computed(() => attempted.value && !draft.back.trim())

function setBaseline(note: NoteSnapshot) {
  baseline.value = note
  Object.assign(draft, { front: note.front, back: note.back, context: note.context ?? '', source: note.source ?? '' })
}

async function load(reload = false) {
  if (busy.value || loading.value) return
  if (reload && !window.confirm('Reload the note? Your current draft will be discarded if loading succeeds.')) return
  loading.value = true
  error.value = null
  try {
    if (!props.services) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    const noteId = String(route.params.noteId)
    const [note, cards] = await Promise.all([loadNote(noteId, props.services), countCards(noteId, props.services)])
    cardCount.value = cards
    if (!note) {
      if (baseline.value) error.value = 'This note no longer exists. Your draft is still here.'
      else missing.value = true
      return
    }
    setBaseline(note)
    missing.value = false
    conflict.value = false
    attempted.value = false
    saved.value = false
  } catch (cause) {
    reportError('Load note', cause)
    error.value = baseline.value ? 'Could not reload the note. Your draft is still here; please try again.' : 'Could not load the note. Please try again.'
  } finally {
    loading.value = false
  }
}

async function save() {
  if (busy.value || loading.value || conflict.value || !baseline.value || !props.services) return
  attempted.value = true
  if (frontInvalid.value || backInvalid.value) return
  busy.value = true
  error.value = null
  saved.value = false
  try {
    setBaseline(await saveNote(baseline.value, { ...draft }, props.services))
    saved.value = true
  } catch (cause) {
    if (cause instanceof StaleNoteError) {
      conflict.value = true
      error.value = 'This note changed or was deleted elsewhere. Your draft is still here. Reload to see the latest note.'
    } else {
      reportError('Save note', cause)
      error.value = 'Could not save your note. Your draft is still here; please try again.'
    }
  } finally {
    busy.value = false
  }
}

function remove() {
  if (busy.value || loading.value || conflict.value || deleted.value || !baseline.value || !props.services) return
  saved.value = false
  confirmingDelete.value = true
}

function onDeleting(pending: boolean) {
  busy.value = pending
  deleting.value = pending
}

async function onDeleted() {
  deleted.value = true
  confirmingDelete.value = false
  await router.push({ name: 'library', state: { notice: 'Note deleted' } })
}

async function closeDeleteDialog() {
  confirmingDelete.value = false
  // After a conflict the Delete that opened the dialog is disabled, so focus goes to Reload note.
  if (conflict.value) {
    await nextTick()
    reloadButton.value?.focus()
  }
}

function onDeleteConflict() {
  conflict.value = true
  error.value = 'This note changed or was deleted elsewhere. Your draft is still here. Reload to see the latest note.'
}

function canLeave() {
  if (deleted.value) return true
  if (busy.value || loading.value) return false
  return !dirty.value || window.confirm('Discard your unsaved changes?')
}
onBeforeRouteLeave(canLeave)
onBeforeRouteUpdate(canLeave)
function beforeUnload(event: BeforeUnloadEvent) {
  if (!deleted.value && (dirty.value || busy.value)) {
    event.preventDefault()
    event.returnValue = ''
  }
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
watch(() => route.params.noteId, () => {
  baseline.value = null
  missing.value = false
  void load()
}, { immediate: true })
</script>

<template>
  <section>
    <p
      v-if="loading"
      role="status"
    >
      Loading note…
    </p>
    <p
      v-if="missing"
      role="status"
    >
      Note not found.
    </p>
    <p
      v-if="error"
      role="alert"
      class="error-text"
    >
      {{ error }}
    </p>
    <button
      v-if="!baseline && error && !loading"
      type="button"
      @click="load()"
    >
      Try again
    </button>
    <form
      v-if="baseline"
      novalidate
      @submit.prevent="save"
    >
      <fieldset
        class="form-panel"
        :disabled="busy || loading"
      >
        <legend class="visually-hidden">
          Note content
        </legend>
        <label>Front (target language)
          <textarea
            v-model="draft.front"
            required
            :aria-invalid="frontInvalid ? 'true' : undefined"
            :aria-describedby="frontInvalid ? 'edit-front-error' : undefined"
          />
        </label>
        <p
          v-if="frontInvalid"
          id="edit-front-error"
          role="alert"
          class="field-error"
        >
          Enter text for the front.
        </p>
        <label>Back (English meaning)
          <textarea
            v-model="draft.back"
            required
            :aria-invalid="backInvalid ? 'true' : undefined"
            :aria-describedby="backInvalid ? 'edit-back-error' : undefined"
          />
        </label>
        <p
          v-if="backInvalid"
          id="edit-back-error"
          role="alert"
          class="field-error"
        >
          Enter text for the back.
        </p>
        <label>Context (optional) <textarea v-model="draft.context" /></label>
        <label>Source (optional) <input
          v-model="draft.source"
          type="text"
        ></label>
        <div class="form-actions">
          <button
            type="submit"
            class="button-primary"
            :disabled="conflict"
          >
            {{ busy && !deleting ? 'Saving…' : 'Save' }}
          </button>
          <button
            v-if="conflict"
            ref="reloadButton"
            type="button"
            @click="load(true)"
          >
            Reload note
          </button>
          <button
            type="button"
            @click="router.push({ name: 'library' })"
          >
            Cancel
          </button>
        </div>
        <button
          type="button"
          class="button-danger-quiet"
          :disabled="conflict"
          @click="remove"
        >
          Delete note
        </button>
      </fieldset>
      <p
        v-if="saved && !dirty"
        role="status"
      >
        Saved.
      </p>
      <p
        v-else-if="busy"
        role="status"
      >
        {{ deleting ? 'Deleting…' : 'Saving…' }}
      </p>
    </form>
    <button
      v-if="!baseline && !loading"
      type="button"
      @click="router.push({ name: 'library' })"
    >
      Back to Library
    </button>
    <DeleteNoteDialog
      :note="confirmingDelete ? baseline : null"
      :card-count="cardCount"
      :services="services"
      :draft-warning="dirty"
      @deleting="onDeleting"
      @deleted="onDeleted"
      @conflict="onDeleteConflict"
      @cancel="closeDeleteDialog"
    />
  </section>
</template>

<style scoped>
section > * + * { margin-top: var(--space-3); }
</style>
