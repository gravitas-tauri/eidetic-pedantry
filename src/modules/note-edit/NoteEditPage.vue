<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useId, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { languagePack, sameGrammar, targetContent } from '../../core/grammar'
import { parseNoteTags } from '../../core/model/noteTags'
import NoteDetails from './NoteDetails.vue'
import { languageName, type Deck } from '../../core/model'
import { reportError } from '../../shared/reportError'
import FormHeaderActions from '../../shared/ui/FormHeaderActions.vue'
import { pageHeaderKey } from '../../shared/ui/pageHeader'
import { StaleDeckError, StaleNoteError } from '../../core/storage'
import type { ImportCheck } from '../capture'
import { GrammarSection, type Word } from '../lexicon'
import { loadNote, newestCheck, saveNote } from './index'
import DeleteNoteDialog from './DeleteNoteDialog.vue'
import type { NoteEditInput, NoteEditServices, NoteSnapshot } from './index'

const props = defineProps<{ services: NoteEditServices | null, sessionNoteId?: string }>()
const emit = defineEmits<{ finish: [saved?: { note: NoteSnapshot, deck: Deck, retiredLexeme?: string }] }>()
const heading = ref<HTMLElement>()
const formId = useId()
const pageHeader = inject(pageHeaderKey, null)
const route = useRoute()
const router = useRouter()
const deck = ref<Deck>()
const destination = computed(() => deck.value && route.query.fromDeck === deck.value.id
  ? { name: 'deck', params: { deckId: deck.value.id } }
  : { name: 'library', state: { filters: router.options.history.state?.filters ?? null } })
const baseline = shallowRef<NoteSnapshot | null>(null)
const check = shallowRef<ImportCheck>()
const word = shallowRef<Word>()
const grammarSection = ref<InstanceType<typeof GrammarSection>>()
const cleared = ref(false)
const retryCheck = ref(false)
let decisionId: string | undefined
const draft = reactive<NoteEditInput>({ targetText: '', meaning: '', context: '', source: '' })
const loading = ref(false)
const linkVersion = ref(0)
async function refreshWord() {
  const original = baseline.value
  if (!props.services || !original) return
  try {
    error.value = null
    const latest = await loadNote(original.id, props.services)
    if (original === baseline.value && latest?.decision?.id === decisionId) word.value = latest?.word
  } catch (cause) {
    reportError('Refresh saved lexeme', cause)
    error.value = 'Could not refresh the linked word. Close and reopen the forms to retry.'
  }
}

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
const pack = computed(() => languagePack(deck.value?.targetLanguageCode ?? ''))
const draftGrammar = computed(() => {
  if (!draft.grammar?.literal || draft.targetText.trim() === baseline.value?.targetText) return draft.grammar
  const grammar = { ...draft.grammar }
  delete grammar.literal
  return grammar
})
const content = computed(() => targetContent(pack.value?.code ?? '', draft.targetText, draftGrammar.value))
const wordChanged = computed(() => {
  const original = baseline.value
  if (!original || (draft.targetText.trim() === original.targetText && sameGrammar(draft.grammar, original.grammar))) return false
  return content.value.targetText !== original.targetText || !sameGrammar(content.value.grammar, original.grammar)
})
const decisionChanged = computed(() => check.value?.link || (cleared.value &&
  (wordChanged.value || !decisionId || word.value?.decision?.type === 'noteLinked')))
const dirty = computed(() => baseline.value !== null && (
  draft.deckId !== baseline.value.deckId ||
  (draft.tagText !== baseline.value.tags.join('\n') && JSON.stringify(parseNoteTags(draft.tagText ?? '')) !== JSON.stringify(baseline.value.tags)) ||
  wordChanged.value || !!content.value.error || draft.meaning.trim() !== baseline.value.meaning ||
  draft.context.trim() !== (baseline.value.context ?? '') || draft.source.trim() !== (baseline.value.source ?? '') ||
  decisionChanged.value || retryCheck.value))
const hintError = computed(() => content.value.error)
const targetInvalid = computed(() => attempted.value && (!draft.targetText.trim() || hintError.value))
const meaningInvalid = computed(() => attempted.value && !draft.meaning.trim())

function setBaseline(note: NoteSnapshot) {
  baseline.value = note
  Object.assign(draft, { deckId: note.deckId, tagText: note.tags.join('\n'), grammar: note.grammar, targetText: note.targetText, meaning: note.meaning, context: note.context ?? '', source: note.source ?? '' })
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
    const noteId = props.sessionNoteId ?? String(route.params.noteId)
    const result = await loadNote(noteId, props.services)
    if (!result) {
      if (baseline.value) error.value = 'This note no longer exists. Your draft is still here.'
      else missing.value = true
      return
    }
    check.value = undefined
    decisionId = result.decision?.id
    word.value = result.word
    cleared.value = retryCheck.value = false
    linkVersion.value++
    deck.value = result.deck
    cardCount.value = result.cardCount
    setBaseline(result.note)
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
  if (!dirty.value || busy.value || loading.value || conflict.value || !baseline.value || !props.services) return
  attempted.value = true
  if (targetInvalid.value || meaningInvalid.value) return
  busy.value = true
  error.value = null
  saved.value = false
  let choiceLost = false
  try {
    let completed = check.value
    if (completed?.link && pack.value) {
      completed = check.value = await newestCheck(baseline.value.id, completed, content.value, pack.value, props.services)
      if (!completed.candidates.some(item => item.id === completed?.selectedId)) {
        choiceLost = true
        error.value = 'The word you chose is no longer in the dictionary. Nothing was saved. Choose another word or clear the choice before saving again.'
        return
      }
    }
    const decision = decisionChanged.value && props.services.linking
      ? { check: completed, expectedId: decisionId, id: props.services.ids.generate() } : undefined
    const note = await saveNote(baseline.value, { ...draft }, props.services, deck.value?.targetLanguageCode, undefined, decision)
    if (decision) decisionId = decision.id
    else if (wordChanged.value && word.value?.decision?.type !== 'noteLinked') decisionId = undefined
    const cache = completed && !decision && (wordChanged.value || retryCheck.value)
    setBaseline(note)
    if (completed && cache && props.services.linking) {
      const { version, cleanedText, candidateIds, candidates } = completed
      try {
        await props.services.linking.store.saveCheck(note.id, { version, cleanedText, candidateIds, candidates })
      } catch (cause) {
        reportError('Save offline word choices', cause)
        retryCheck.value = true
        error.value = 'Note saved. Could not save offline choices. Press Save to retry.'
        return
      }
      linkVersion.value++
    }
    check.value = undefined
    cleared.value = retryCheck.value = false
    saved.value = true
    if (props.sessionNoteId && deck.value) {
      const prior = word.value?.decision
      const retiredLexeme = decision && prior?.type === 'noteLinked' && prior.lexemeId !== completed?.selectedId
        ? prior.lexemeId : undefined
      emit('finish', { note, deck: deck.value, retiredLexeme })
    }
    else void router.push(destination.value)
  } catch (cause) {
    if (cause instanceof StaleDeckError) {
      draft.deckId = baseline.value.deckId
      error.value = 'That deck is unavailable. Nothing was saved. Check the deck before saving again.'
    } else if (cause instanceof StaleNoteError) {
      conflict.value = true
      error.value = 'This note changed or was deleted elsewhere. Your draft is still here. Reload to see the latest note.'
    } else {
      reportError('Save note', cause)
      error.value = 'Could not save your note. Your draft is still here; please try again.'
    }
  } finally {
    // The session keeps this editor mounted until its grammar refresh finishes.
    if (!props.sessionNoteId || !saved.value) busy.value = false
    // A conflict disables Save, so focus moves to the way forward.
    if (conflict.value) void nextTick(() => reloadButton.value?.focus())
    if (choiceLost) void nextTick(() => grammarSection.value?.focusChoice())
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
  await router.push({ ...destination.value, state: { ...destination.value.state, notice: 'Note deleted' } })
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
function cancel() {
  if (!props.sessionNoteId) return router.push(destination.value)
  if (canLeave()) emit('finish')
}

onBeforeRouteLeave(canLeave)
onBeforeRouteUpdate(canLeave)
function beforeUnload(event: BeforeUnloadEvent) {
  if (!deleted.value && (dirty.value || busy.value)) {
    event.preventDefault()
    event.returnValue = ''
  }
}
onMounted(() => {
  window.addEventListener('beforeunload', beforeUnload)
  heading.value?.focus()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
watch(() => props.sessionNoteId ?? route.params.noteId, () => {
  word.value = undefined
  baseline.value = null
  missing.value = false
  void load()
}, { immediate: true })
</script>

<template>
  <section>
    <h3
      v-if="sessionNoteId"
      ref="heading"
      :class="{ 'visually-hidden': pageHeader }"
      tabindex="-1"
    >
      Edit note
    </h3>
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
      :id="formId"
      novalidate
      @submit.prevent="save"
    >
      <fieldset
        class="form-panel note-fields"
        :disabled="busy || loading"
      >
        <legend class="visually-hidden">
          Note content
        </legend>
        <p
          v-if="deck"
          class="muted"
        >
          Deck · {{ deck.name }}
        </p>
        <label>Target text{{ deck ? ' (' + languageName(deck.targetLanguageCode) + ')' : '' }}
          <textarea
            v-model="draft.targetText"
            :lang="deck?.targetLanguageCode"
            required
            :aria-invalid="targetInvalid ? 'true' : undefined"
            :aria-describedby="targetInvalid ? 'edit-targetText-error' : undefined"
          />
        </label>
        <p
          v-if="targetInvalid"
          id="edit-targetText-error"
          role="alert"
          class="field-error"
        >
          {{ hintError || 'Enter target text.' }}
        </p>
        <label>Meaning{{ deck ? ' (' + languageName(deck.baseLanguageCode) + ')' : '' }}
          <textarea
            v-model="draft.meaning"
            :lang="deck?.baseLanguageCode"
            required
            :aria-invalid="meaningInvalid ? 'true' : undefined"
            :aria-describedby="meaningInvalid ? 'edit-meaning-error' : undefined"
          />
        </label>
        <p
          v-if="meaningInvalid"
          id="edit-meaning-error"
          role="alert"
          class="field-error"
        >
          Enter a meaning.
        </p>
        <GrammarSection
          v-if="pack"
          :key="linkVersion"
          ref="grammarSection"
          v-model="check"
          v-model:cleared="cleared"
          editing
          :changed="wordChanged"
          :language="pack.code"
          :text="draft.targetText"
          :grammar="draftGrammar"
          :lexicon="services?.linking ? services.lexicon : undefined"
          :word="word"
          @remove="draft.grammar = $event"
          @refresh="refreshWord"
        />
        <NoteDetails
          v-model:context="draft.context"
          v-model:source="draft.source"
          v-model:tags="draft.tagText"
        />
        <div class="form-actions">
          <FormHeaderActions
            :form="formId"
            :saving="busy && !deleting"
            :busy="deleting || loading"
            :save-disabled="conflict || !dirty"
            @cancel="cancel"
          />
          <button
            v-if="conflict"
            ref="reloadButton"
            type="button"
            @click="load(true)"
          >
            Reload note
          </button>
        </div>
        <button
          v-if="!sessionNoteId"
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
      @click="cancel"
    >
      {{ sessionNoteId ? 'Back to card' : 'Back to Library' }}
    </button>
    <DeleteNoteDialog
      :deck="deck"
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
