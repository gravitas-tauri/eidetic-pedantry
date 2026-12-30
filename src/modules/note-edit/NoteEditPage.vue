<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useId, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { languagePack, sameGrammar, targetContent } from '../../core/grammar'
import type { Lexeme } from '../../core/lexicon'
import NoteDetails from './NoteDetails.vue'
import GrammarFields from './GrammarFields.vue'
import { languageName, type Note, type Deck } from '../../core/model'
import { reportError } from '../../shared/reportError'
import FormHeaderActions from '../../shared/ui/FormHeaderActions.vue'
import { pageHeaderKey } from '../../shared/ui/pageHeader'
import { StaleDeckError, StaleNoteError } from '../../core/storage'
import type { ImportCheck } from '../capture'
import { DraftWord, WordSection } from '../lexicon'
import { loadNote, saveNote } from './index'
import DeleteNoteDialog from './DeleteNoteDialog.vue'
import type { NoteEditInput, NoteEditServices, NoteSnapshot } from './index'

const props = defineProps<{ services: NoteEditServices | null, sessionNoteId?: string }>()
const emit = defineEmits<{ finish: [saved?: { note: NoteSnapshot, deck: Deck }] }>()
const heading = ref<HTMLElement>()
const formId = useId()
const pageHeader = inject(pageHeaderKey, null)
const route = useRoute()
const router = useRouter()
const deck = ref<Deck>()
const destination = computed(() => deck.value && route.query.fromDeck === deck.value.id
  ? { name: 'deck', params: { deckId: deck.value.id } }
  : { name: 'library' })
const baseline = shallowRef<NoteSnapshot | null>(null)
const check = shallowRef<ImportCheck>()
const chosen = computed(() => check.value?.candidates.find(item => item.id === check.value?.selectedId))
const hasLink = ref(false)
let decisionId: string | undefined
const draft = reactive<NoteEditInput>({ targetText: '', meaning: '', context: '', source: '' })
const loading = ref(false)
const linking = ref(false)
const linkVersion = ref(0)
const linkedWord = shallowRef<Lexeme>()
const evidence = shallowRef<Lexeme>()

function updateWord(source?: Lexeme, linked?: Lexeme) {
  linkedWord.value = source
  evidence.value = linked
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
watch(wordChanged, changed => { if (!changed) check.value = undefined }, { flush: 'sync' })
const dirty = computed(() => baseline.value !== null && (
  draft.deckId !== baseline.value.deckId || draft.tagText !== baseline.value.tags.join('\n') ||
  wordChanged.value || draft.meaning !== baseline.value.meaning || draft.context !== (baseline.value.context ?? '') || draft.source !== (baseline.value.source ?? '') ||
  !!check.value))
const hintError = computed(() => content.value.error)
const targetInvalid = computed(() => attempted.value && (!draft.targetText.trim() || hintError.value))
const meaningInvalid = computed(() => attempted.value && !draft.meaning.trim())

function applyDecision(id: string, linked: boolean, note: Note) {
  decisionId = id
  hasLink.value = linked
  if (!sameGrammar(baseline.value?.grammar, note.grammar)) {
    if (baseline.value) baseline.value = { ...baseline.value, grammar: note.grammar }
    draft.grammar = note.grammar
  }
}

function setBaseline(note: NoteSnapshot) {
  baseline.value = note
  Object.assign(draft, { deckId: note.deckId, tagText: note.tags.join('\n'), grammar: note.grammar, targetText: note.targetText, meaning: note.meaning, context: note.context ?? '', source: note.source ?? '' })
}

async function load(reload = false) {
  if (linking.value || busy.value || loading.value) return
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
    hasLink.value = result.decision?.type === 'noteLinked'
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
  if (linking.value || busy.value || loading.value || conflict.value || !baseline.value || !props.services) return
  attempted.value = true
  if (targetInvalid.value || meaningInvalid.value) return
  busy.value = true
  error.value = null
  saved.value = false
  try {
    const completed = check.value
    const decision = completed && (completed.link || completed.cleared) && props.services.linking
      ? { check: completed, expectedId: decisionId, id: props.services.ids.generate() } : undefined
    const note = await saveNote(baseline.value, { ...draft }, props.services, deck.value?.targetLanguageCode, undefined, decision)
    if (decision) {
      decisionId = decision.id
      hasLink.value = !decision.check.cleared
      linkVersion.value++
    } else if (wordChanged.value && !hasLink.value) decisionId = undefined
    setBaseline(note)
    if (completed && !decision && props.services.linking) {
      const { version, cleanedText, candidateIds, candidates } = completed
      try {
        await props.services.linking.store.saveCheck(note.id, { version, cleanedText, candidateIds, candidates })
      } catch (cause) {
        reportError('Save offline word choices', cause)
        error.value = 'Note saved. Could not save offline choices. Check the lexicon again when online.'
        return
      }
      linkVersion.value++
    }
    saved.value = true
    if (props.sessionNoteId && deck.value) emit('finish', { note, deck: deck.value })
    else if (destination.value.name === 'deck') void router.push(destination.value)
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
  }
}

function remove() {
  if (linking.value || busy.value || loading.value || conflict.value || deleted.value || !baseline.value || !props.services) return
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
  await router.push({ ...destination.value, state: { notice: 'Note deleted' } })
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
  if (linking.value || busy.value || loading.value) return false
  return !dirty.value || window.confirm('Discard your unsaved changes?')
}
function cancel() {
  if (!props.sessionNoteId) return router.push(destination.value)
  if (canLeave()) emit('finish')
}

onBeforeRouteLeave(canLeave)
onBeforeRouteUpdate(canLeave)
function beforeUnload(event: BeforeUnloadEvent) {
  if (!deleted.value && (dirty.value || busy.value || linking.value)) {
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
  updateWord()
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
        :disabled="busy || loading || linking"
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
        <DraftWord
          v-if="wordChanged && pack && services?.lexicon && services.linking && !sessionNoteId"
          v-model="check"
          :linked="hasLink"
          :language="pack.code"
          :text="draft.targetText"
          :meaning="draft.meaning"
          :grammar="draftGrammar"
          :lexicon="services.lexicon"
        />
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
        <GrammarFields
          v-if="pack"
          v-model="draft.grammar"
          :pack="pack"
          :text="draft.targetText"
          :evidence="chosen ?? evidence"
          :word="chosen ?? (draft.targetText === baseline.targetText ? linkedWord : undefined)"
        />
        <NoteDetails
          v-model:context="draft.context"
          v-model:source="draft.source"
          v-model:tags="draft.tagText"
        />
        <WordSection
          v-if="services?.linking && pack"
          :key="baseline.id + linkVersion"
          :hide-controls="!!sessionNoteId || wordChanged"
          :note="baseline"
          :service="services.linking"
          @linked-word="updateWord"
          @decision="applyDecision"
          @saving="linking = $event"
        />
        <div class="form-actions">
          <FormHeaderActions
            :form="formId"
            :saving="busy && !deleting"
            :busy="deleting || loading || linking"
            :save-disabled="conflict"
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
