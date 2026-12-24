<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { languagePack, sameGrammar } from '../../core/grammar'
import type { Lexeme } from '../../core/lexicon'
import GrammarFields from './GrammarFields.vue'
import { languageName, type Deck } from '../../core/model'
import { reportError } from '../../shared/reportError'
import { StaleDeckError, StaleNoteError, type NoteCardChoice } from '../../core/storage'
import { WordSection } from '../lexicon'
import { loadNote, saveNote } from './index'
import DeleteNoteDialog from './DeleteNoteDialog.vue'
import type { NoteEditInput, NoteEditServices, NoteSnapshot } from './index'

const props = defineProps<{ services: NoteEditServices | null, sessionNoteId?: string }>()
const emit = defineEmits<{ finish: [saved?: { note: NoteSnapshot, deck: Deck }] }>()
const heading = ref<HTMLElement>()
const route = useRoute()
const router = useRouter()
const deck = ref<Deck>()
const destinations = ref<Deck[]>([])
const baseline = ref<NoteSnapshot | null>(null)
const choices = ref<NoteCardChoice[]>([])
const choiceBaseline = shallowRef<NoteCardChoice[]>([])
const draft = reactive<NoteEditInput>({ targetText: '', meaning: '', context: '', source: '' })
const loading = ref(false)
const linking = ref(false)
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
const wordChanged = computed(() => draft.targetText !== baseline.value?.targetText || !sameGrammar(draft.grammar, baseline.value?.grammar))
const dirty = computed(() => baseline.value !== null && (
  draft.deckId !== baseline.value.deckId || draft.tagText !== baseline.value.tags.join('\n') ||
  wordChanged.value || draft.meaning !== baseline.value.meaning || draft.context !== (baseline.value.context ?? '') || draft.source !== (baseline.value.source ?? '') ||
  choices.value.some((choice, index) => choice.enabled !== choiceBaseline.value[index]?.enabled)))
const targetInvalid = computed(() => attempted.value && !draft.targetText.trim())
const meaningInvalid = computed(() => attempted.value && !draft.meaning.trim())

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
    deck.value = result.deck
    destinations.value = result.destinations
    cardCount.value = result.cardCount
    choices.value = structuredClone(result.choices)
    choiceBaseline.value = structuredClone(result.choices)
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
    const changedChoices = choices.value.some((choice, index) => choice.enabled !== choiceBaseline.value[index]?.enabled)
    const changes: NoteCardChoice[] | undefined = changedChoices ? choices.value.flatMap((choice, index) => choice.enabled === choiceBaseline.value[index]!.enabled ? [] : [{ type: choice.type, cards: choiceBaseline.value[index]!.cards.map(card => ({ id: card.id, visibility: card.visibility })), enabled: choice.enabled }]) : undefined
    setBaseline(await saveNote(baseline.value, { ...draft }, props.services, deck.value?.targetLanguageCode, changes))
    if (changes) {
      for (const choice of changes) {
        if (choice.newCardId) choice.cards = [{ id: choice.newCardId, visibility: undefined }]
        else choice.cards = choice.cards.map(card => ({ ...card, visibility: choice.enabled ? card.visibility === 'suspended' ? 'active' : card.visibility : 'suspended' }))
      }
      cardCount.value += changes.filter(choice => choice.newCardId).length
      choiceBaseline.value = choiceBaseline.value.map(choice => changes.find(change => change.type === choice.type) ?? choice)
      choices.value = choiceBaseline.value.map(choice => ({ ...choice, cards: choice.cards.map(card => ({ ...card })) }))
    }
    saved.value = true
    if (props.sessionNoteId) {
      // The editor can see decks created after the session started.
      const destination = destinations.value.find(item => item.id === baseline.value?.deckId)!
      emit('finish', { note: baseline.value, deck: destination })
    }
  } catch (cause) {
    if (cause instanceof StaleDeckError) {
      destinations.value = destinations.value.filter(item => item.id !== draft.deckId)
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
    busy.value = false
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
  if (linking.value || busy.value || loading.value) return false
  return !dirty.value || window.confirm('Discard your unsaved changes?')
}
function cancel() {
  if (!props.sessionNoteId) return router.push({ name: 'library' })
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
      novalidate
      @submit.prevent="save"
    >
      <fieldset
        class="form-panel"
        :disabled="busy || loading || linking"
      >
        <legend class="visually-hidden">
          Note content
        </legend>
        <p v-if="destinations.length === 1">
          Deck · {{ destinations[0]?.name }}
        </p>
        <label v-else-if="deck">Deck (same languages)
          <select v-model="draft.deckId">
            <option
              v-for="item in destinations"
              :key="item.id"
              :value="item.id"
            >
              {{ item.name }}
            </option>
          </select>
        </label>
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
          Enter target text.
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
        <label>Context (optional) <textarea v-model="draft.context" /></label>
        <label>Source (optional) <input
          v-model="draft.source"
          type="text"
        ></label>
        <label>Note tags (one per line, optional) <textarea v-model="draft.tagText" /></label>
        <fieldset>
          <legend>Card types</legend>
          <label
            v-for="choice in choices"
            :key="choice.type"
            class="check-choice"
          >
            <input
              v-model="choice.enabled"
              type="checkbox"
            >
            {{ choice.type === 'recognition' ? 'Recognition' : 'Production' }}
          </label>
        </fieldset>
        <p class="muted">
          Editing keeps your cards and review history. Add a new note for a different word.
        </p>
        <GrammarFields
          v-if="pack"
          v-model="draft.grammar"
          :pack="pack"
          :text="draft.targetText"
          :evidence="evidence"
          :word="draft.targetText === baseline.targetText ? linkedWord : undefined"
        />
        <WordSection
          v-if="services?.linking && pack"
          :key="baseline.id"
          :hide-controls="!!sessionNoteId || wordChanged"
          :note="baseline"
          :service="services.linking"
          @linked-word="updateWord"
          @saving="linking = $event"
          @generated="cardCount += $event"
        />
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
            @click="cancel"
          >
            Cancel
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
