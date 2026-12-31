<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, ref, shallowRef, watch, watchEffect } from 'vue'
import { cardTypeName, languageName, type Deck, type Card, type Grade, type Note } from '../core/model'
import { ReplayError } from '../core/events'
import { defaultPractice, objective, selectPractice } from '../core/selection/practice'
import { presentQuestion } from '../core/selection/presentation'
import type { Lexeme } from '../core/lexicon'
import { normalise, same, type Selection } from '../core/selection/saved'
import { loggedFilters } from '../infra/storage/sessionFilters'
import { useSelections } from './savedSelections'
import SaveFilter from './SaveFilter.vue'
import SessionFilters from './SessionFilters.vue'
import { selectSession } from '../core/selection'
import NoteEditPage from '../modules/note-edit/NoteEditPage.vue'
import type { NoteSnapshot } from '../modules/note-edit'
import { loadPractice, generateForStart, changeCardVisibility, gradeCard, ReviewClockError, loadSessionSettings, loadStudySnapshot, saveSessionSettings } from '../modules/study'
import { servicesKey } from './providers'
import { headerActionTarget, pageHeaderKey } from '../shared/ui/pageHeader'
import { reportError } from '../shared/reportError'

defineProps<{ resuming?: boolean }>()
const services = inject(servicesKey)
const queue = shallowRef<readonly Card[] | null>(null)
const notes = shallowRef(new Map<string, Note>())
const decks = shallowRef(new Map<string, Deck>())
const index = ref(0)
const revealed = ref(false)
const saving = ref(false)
defineExpose({ saving, refreshAfterResume })
const editing = ref(false)
const hiding = ref(false)
const notice = ref('')
const saveError = ref('')
const loading = ref(false)
const error = ref<'defaults' | 'start' | null>(null)
const languageError = 'Could not load card languages.'
const answer = ref<HTMLElement>()
const returnButton = ref<HTMLButtonElement>()
const errorMessage = ref('Could not start your session. Please try again.')
const loadingMessage = ref('Preparing your session…')
const settingsLoading = ref(true)
const settingsError = ref(false)
const settingsRecovered = ref(false)
const filters = ref<InstanceType<typeof SessionFilters>>()
const practice = ref(defaultPractice())
const screen = ref<'home' | 'saved' | 'configure'>('home')
const filterStore = loggedFilters(() => services?.value ?? undefined)
const { preferences, problem, remember, rename, retry, replace, message, cancelPending } = useSelections(filterStore)
const originalFilter = ref<Selection>()
const managing = ref(false)
const pendingCriteria = ref(false)
const savingSelection = ref(false)

async function restoreFilterFocus() {
  await nextTick()
  if (document.activeElement !== document.body) return
  if (problem.value) retryButton.value?.focus()
  else if (showingSummary.value) summary.value?.focus()
  else if (current.value) (revealed.value ? answer.value : revealButton.value)?.focus()
  else (destination.value ?? menu.value?.querySelector('button'))?.focus()
}

async function saveSelection(item: Selection) {
  if (savingSelection.value || loading.value || problem.value) return
  savingSelection.value = true
  try {
    await replace(undefined, item)
  } finally {
    savingSelection.value = false
    await restoreFilterFocus()
  }
}
const retryButton = ref<HTMLButtonElement>()

function retryLocalData() {
  preferences.value = filterStore.retryLocal(preferences.value)
  if (preferences.value.repeatProblem === 'import') return retryFilters()
  void restoreFilterFocus()
}

async function retryFilters() {
  if (loading.value) return
  const editingCriteria = pendingCriteria.value
  loadingMessage.value = 'Retrying filters…'
  loading.value = true
  const saved = await retry()
  loading.value = false
  if (!editingCriteria) return restoreFilterFocus()
  if (saved) {
    pendingCriteria.value = false
    showSavedFilters()
  } else {
    await nextTick()
    retryButton.value?.focus()
  }
}

async function changeSavedFilter(item: Selection, action: 'rename' | 'delete') {
  if (loading.value) return
  loadingMessage.value = action === 'rename' ? 'Renaming filter…' : 'Deleting filter…'
  loading.value = true
  const saved = await (action === 'rename' ? rename(item, newName.value) : replace(item))
  renaming.value = undefined
  loading.value = false
  await nextTick()
  if (saved) destination.value?.focus()
  else retryButton.value?.focus()
}

function modifyFilter(item: Selection, duplicate: boolean) {
  configure(false)
  practice.value = { ...normalise(item.practice), review: false }
  originalFilter.value = duplicate ? undefined : item
  managing.value = true
}

async function saveCriteria() {
  if (!filters.value || loading.value) return
  loading.value = true
  loadingMessage.value = 'Saving filter…'
  const saved = await replace(originalFilter.value, { name: filters.value.describe(), practice: normalise(practice.value) })
  loading.value = false
  if (!saved) {
    pendingCriteria.value = true
    await nextTick()
    retryButton.value?.focus()
    return
  }
  showSavedFilters()
}

function showSavedFilters() {
  clearEmptyResult()
  if (error.value === 'start') error.value = null
  validationError.value = ''
  originalFilter.value = undefined
  managing.value = false
  screen.value = 'saved'
}
const saveFilter = ref(false)
const selection = ref<Selection>()
const renaming = ref<Selection>()
const newName = ref('')
const savedName = computed(() => practice.value.objectives.length &&
  preferences.value.saved.find(item => same(item.practice, practice.value))?.name)
const menu = ref<HTMLElement>()
const destination = ref<HTMLHeadingElement>()

watch(screen, () => {
  // A failed launch has its own recovery action.
  if (error.value !== 'start') destination.value?.focus()
}, { flush: 'post' })

function configure(review: boolean) {
  managing.value = false
  originalFilter.value = undefined
  message.value = ''
  practice.value = { ...defaultPractice(), review }
  screen.value = 'configure'
  saveFilter.value = false
  selection.value = undefined
  clearEmptyResult()
}

async function launch(item: Selection) {
  if (!filtersReady.value || loading.value) return
  managing.value = false
  originalFilter.value = undefined
  practice.value = normalise(item.practice)
  saveFilter.value = false
  selection.value = undefined
  await nextTick()
  await start()
  if (!current.value && !validationError.value) {
    screen.value = 'configure'
    await nextTick()
    if (document.activeElement === document.body) startButton.value?.focus()
  }
}

function goHome() {
  screen.value = 'home'
  if (pendingCriteria.value) cancelPending()
  pendingCriteria.value = false
  message.value = ''
  renaming.value = undefined
  validationError.value = ''
  clearEmptyResult()
  error.value = null
  void nextTick(() => menu.value?.querySelector('button')?.focus())
}
const reviewGrammar = shallowRef(new Set<string>())
const words = shallowRef<ReadonlyMap<string, Lexeme>>(new Map())
const restricted = computed(() => {
  const { decks, tags, objectives } = practice.value
  return !!(decks.length || tags.length || objectives.length !== 2 ||
    !objectives.includes('recognition') || !objectives.includes('production'))
})
const filtersReady = ref(false)
const size = ref('10')
const minimumNew = ref('5')
const savedSettings = ref({ size: 10, minimumNew: 5 })
const defaultsChanged = computed(() => String(size.value) !== String(savedSettings.value.size) || String(minimumNew.value) !== String(savedSettings.value.minimumNew))
const sizeInput = ref<HTMLInputElement>()
const saveDefaultsButton = ref<HTMLButtonElement>()
const validationError = ref('')
const settingsSaved = ref(false)
const emptyMessage = ref('')
const noCards = ref(false)
const counts = ref<Record<Grade, number>>({ again: 0, hard: 0, good: 0, easy: 0 })
const reviewed = computed(() => Object.values(counts.value).reduce((total, count) => total + count, 0))
const ended = ref(false)
const startButton = ref<HTMLButtonElement | null>(null)
const revealButton = ref<HTMLButtonElement | null>(null)
const flashcard = ref<HTMLElement | null>(null)
const revealedHeight = ref(0)
const grades = ref<HTMLElement | null>(null)
const summary = ref<HTMLElement | null>(null)
const emit = defineEmits<{ reviewed: [], addNote: [] }>()
const skippedGrammar = new Set<string>()
function skipRetiredQuestions() {
  while (current.value && skippedGrammar.has(current.value.id)) index.value++
}
const current = computed(() => queue.value?.[index.value])
function resolveCard(card: Card) {
  const item = notes.value.get(card.noteId)
  return presentQuestion(card, item, item && decks.value.get(item.deckId), words.value.get(card.noteId))
}
const sides = computed(() => current.value && resolveCard(current.value))
const note = computed(() => notes.value.get(current.value?.noteId ?? ''))
const showingSummary = computed(() => !!queue.value?.length && (ended.value || !current.value))
const pageHeader = inject(pageHeaderKey, null)

// In the app, the header shows the session's progress and End session, and the summary's title.
watchEffect(() => {
  if (!pageHeader) return
  pageHeader.session = current.value && note.value && !ended.value && queue.value
    ? { position: index.value + 1, total: queue.value.length }
    : null
  pageHeader.title = editing.value ? 'Edit note' : showingSummary.value ? (ended.value ? 'Session ended' : 'Session complete') : null
})
onUnmounted(() => {
  if (!pageHeader) return
  pageHeader.session = null
  pageHeader.title = null
})

async function loadSettings() {
  settingsLoading.value = true
  settingsError.value = false
  try {
    if (!services?.value) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    const settings = await loadSessionSettings(services.value, () => { settingsRecovered.value = true })
    size.value = String(settings.size)
    minimumNew.value = String(settings.minimumNew)
    savedSettings.value = settings
  } catch (cause) {
    reportError('Load session settings', cause)
    settingsError.value = true
  } finally {
    settingsLoading.value = false
  }
}

let focusWhenReady = false
async function choicesReady(ready: boolean) {
  filtersReady.value = ready
  if (ready && focusWhenReady) {
    focusWhenReady = false
    await nextTick()
    if (screen.value === 'configure') (startButton.value ?? destination.value)?.focus()
    else menu.value?.querySelector('button')?.focus()
  }
}

async function retrySettings() {
  focusWhenReady = true
  await loadSettings()
}

onMounted(loadSettings)

function selectedSettings() {
  const sessionSize = Number(size.value)
  const minimum = Number(minimumNew.value)
  if (!/^\d+$/.test(size.value) || !Number.isSafeInteger(sessionSize) || sessionSize < 1) {
    validationError.value = 'Session size must be a positive whole number.'
    return null
  }
  if (!/^\d+$/.test(minimumNew.value) || !Number.isSafeInteger(minimum) || minimum > sessionSize) {
    validationError.value = 'Minimum new cards must be a whole number between zero and the session size.'
    return null
  }
  validationError.value = ''
  return { size: sessionSize, minimumNew: minimum }
}

async function saveDefaults() {
  if (loading.value || saving.value || settingsLoading.value || settingsError.value || !defaultsChanged.value) return
  settingsSaved.value = false
  const settings = selectedSettings()
  if (!settings) return
  loading.value = true
  error.value = null
  loadingMessage.value = 'Saving session defaults…'
  errorMessage.value = 'Could not save session defaults. Please try again.'
  try {
    if (!services?.value) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    await saveSessionSettings(settings, services.value)
    savedSettings.value = settings
    settingsSaved.value = true
  } catch (cause) {
    reportError('Save session settings', cause)
    error.value = 'defaults'
  } finally {
    loading.value = false
  }
  if (settingsSaved.value) {
    await nextTick()
    if (document.activeElement === document.body || document.activeElement === saveDefaultsButton.value) sizeInput.value?.focus()
  }
}

async function start() {
  if (!practice.value.objectives.length || !filtersReady.value) return
  if (loading.value || saving.value || settingsLoading.value || settingsError.value) return
  settingsSaved.value = false
  const settings = selectedSettings()
  if (!settings) return
  loading.value = true
  error.value = null
  message.value = ''
  loadingMessage.value = 'Preparing your session…'
  errorMessage.value = 'Could not start your session. Please try again.'
  notice.value = ''
  emptyMessage.value = ''
  noCards.value = false
  queue.value = null
  let generated = false
  try {
    if (!services?.value) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    generated = await generateForStart(services.value, practice.value)
    const snapshot = await loadStudySnapshot(services.value, practice.value)
    words.value = snapshot.words
    reviewGrammar.value = new Set([...snapshot.decisions].filter(([, decision]) => decision.review).map(([id]) => id))
    const cards = selectSession(snapshot.cards, services.value.scheduler, snapshot.now, settings, Math.random)
    notes.value = new Map(snapshot.notes.map(item => [item.id, item]))
    decks.value = new Map(snapshot.decks.map(item => [item.id, item]))
    if (cards.some(card => !resolveCard(card))) {
      errorMessage.value = languageError
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Session contains an unsupported or missing card')
    }
    if (cards.length) {
      await saveSessionSettings(settings, services.value)
      savedSettings.value = settings
      selection.value = { name: savedName.value || filters.value!.describe(), practice: normalise(practice.value) }
      remember(selection.value, saveFilter.value)
      saveFilter.value = false
    } else if (restricted.value && !snapshot.notes.length) {
      emptyMessage.value = 'No notes match these filters.'
    } else if (restricted.value && !snapshot.cards.length) {
      emptyMessage.value = 'No eligible cards for these notes. Check the session filters and hidden cards.'
    } else if (!snapshot.cards.length && snapshot.matchingCards.length) {
      emptyMessage.value = 'All matching cards are buried for today or suspended.'
    } else if (!snapshot.cards.length && snapshot.hasStoredCards) {
      emptyMessage.value = 'No playable cards are available.'
    } else if (snapshot.cards.length === 0) {
      noCards.value = true
      emptyMessage.value = 'Add a note to start studying.'
    } else if (snapshot.nextDue) {
      emptyMessage.value = `No cards are due. Next card due: ${new Date(snapshot.nextDue).toLocaleString()}.`
    }
    index.value = 0
    counts.value = { again: 0, hard: 0, good: 0, easy: 0 }
    ended.value = false
    revealed.value = false
    revealedHeight.value = 0
    saveError.value = ''
    skippedGrammar.clear()
    queue.value = cards
  } catch (cause) {
    if (cause instanceof ReplayError && ['invalidDeck', 'deckLanguageChange', 'invalidCardAddition'].includes(cause.reason)) {
      errorMessage.value = languageError
    }
    if (generated) await filters.value?.reload()
    reportError('Start session', cause)
    error.value = 'start'
  } finally {
    loading.value = false
  }
  if (error.value && errorMessage.value === languageError) {
    await nextTick()
    returnButton.value?.focus()
  } else if (current.value) {
    await nextTick()
    revealButton.value?.focus()
  } else if (error.value === 'start' || queue.value?.length === 0) {
    await nextTick()
    if (document.activeElement === document.body) startButton.value?.focus()
  }
}

async function advance() {
  index.value++
  skipRetiredQuestions()
  revealed.value = false
  revealedHeight.value = 0
  emit('reviewed')
  await nextTick()
  if (current.value) revealButton.value?.focus()
  else summary.value?.focus()
}

function editNote() {
  notice.value = saveError.value = ''
  editing.value = true
}

async function finishEdit(saved?: { note: NoteSnapshot, deck: Deck, retiredLexeme?: string }) {
  if (saved) {
    const { note: updated, deck } = saved
    decks.value = new Map(decks.value).set(deck.id, deck)
    notes.value = new Map(notes.value).set(updated.id, { ...updated, tags: [...updated.tags] })
    notice.value = 'Note saved.'
    if (services?.value?.linking) {
      try {
        const { library, copies, checks } = await loadPractice(services.value)
        const result = selectPractice(library, defaultPractice(), copies, checks)
        const word = result.words.get(updated.id)
        const next = new Map(words.value)
        if (word) next.set(updated.id, word)
        else next.delete(updated.id)
        words.value = next
        const review = new Set(reviewGrammar.value)
        if (result.decisions.get(updated.id)?.review) review.add(updated.id)
        else review.delete(updated.id)
        reviewGrammar.value = review
      } catch (cause) {
        reportError('Refresh edited grammar', cause)
        notice.value = 'Note saved. Could not refresh grammar. Reopen Study to try again.'
      }
    }
  }
  if (saved?.retiredLexeme && queue.value) {
    const before = skippedGrammar.size
    for (const card of queue.value.slice(index.value)) {
      if (card.noteId === saved.note.id && card.form?.lexemeId === saved.retiredLexeme) skippedGrammar.add(card.id)
    }
    const count = skippedGrammar.size - before
    if (count) notice.value += ' Skipped ' + count + (count === 1 ? ' grammar question.' : ' grammar questions.')
    if (current.value && skippedGrammar.has(current.value.id)) {
      editing.value = false
      return advance()
    }
  }
  editing.value = false
  await nextTick()
  if (revealed.value) answer.value?.focus()
  else revealButton.value?.focus()
}

async function hideCard(action: 'bury' | 'suspend', event: Event) {
  if (!services?.value || !current.value || saving.value) return
  const button = event.currentTarget as HTMLButtonElement
  saving.value = hiding.value = true
  saveError.value = notice.value = ''
  try {
    const changed = await changeCardVisibility(current.value.id, action, services.value)
    notice.value = !changed ? 'Card already suspended.' : action === 'bury' ? 'Card buried for today.' : 'Card suspended.'
  } catch (cause) {
    reportError('Hide study card', cause)
    saveError.value = 'Could not hide this card. Please try again.'
  } finally {
    saving.value = hiding.value = false
  }
  if (!saveError.value) return advance()
  await nextTick()
  button.focus()
}

async function grade(value: Grade) {
  if (!services?.value || !current.value || !revealed.value || saving.value) return
  saving.value = true
  saveError.value = ''
  try {
    await gradeCard(current.value.id, value, services.value)
    counts.value[value]++
    notice.value = ''
  } catch (cause) {
    if (cause instanceof ReviewClockError) {
      saveError.value = 'Your device clock is earlier than this card\'s last review. Nothing was saved. Check the clock, then try again.'
    } else {
      reportError('Save review', cause)
      saveError.value = 'Could not save your review. Please try again.'
    }
  } finally {
    saving.value = false
  }
  if (!saveError.value) return advance()
  // The grades were disabled during the save, which can drop focus from the chosen one.
  await nextTick()
  if (document.activeElement === document.body) grades.value?.querySelector<HTMLElement>(`[data-grade="${value}"]`)?.focus()
}

async function reveal() {
  revealedHeight.value = flashcard.value?.getBoundingClientRect().height ?? 0
  revealed.value = true
  await nextTick()
  answer.value?.focus({ preventScroll: true })
}

// Reload the preview snapshot while retaining the criteria and limits owned here.
const previewRevision = ref(0)
function refreshAfterResume() {
  clearEmptyResult()
  filtersReady.value = false
  previewRevision.value++
}

function clearEmptyResult() {
  if (queue.value?.length === 0) queue.value = null
}

async function reset() {
  error.value = null
  queue.value = null
  notes.value = new Map()
  decks.value = new Map()
  index.value = 0
  counts.value = { again: 0, hard: 0, good: 0, easy: 0 }
  ended.value = false
  revealed.value = false
  revealedHeight.value = 0
  saveError.value = ''
  goHome()
  focusWhenReady = true
}

async function end() {
  if (saving.value || !current.value) return
  if (reviewed.value === 0) {
    await reset()
  } else {
    ended.value = true
    await nextTick()
    summary.value?.focus()
  }
}
</script>

<template>
  <section
    class="study"
    aria-labelledby="session-heading"
  >
    <h2
      id="session-heading"
      class="visually-hidden"
    >
      Study session
    </h2>
    <p
      v-if="message && !problem && !loading && !savingSelection"
      role="status"
    >
      {{ message }}
    </p>
    <p
      v-if="preferences.repeatProblem && !problem"
      role="alert"
    >
      {{ preferences.repeatProblem === 'import' ? 'Local filters need importing.' : preferences.repeatProblem === 'read' ? 'Could not read local Repeat data.' : 'Could not save local Repeat data.' }}
      <button
        type="button"
        :disabled="loading"
        @click="retryLocalData"
      >
        Retry local data
      </button>
    </p>
    <p
      v-if="problem"
      role="alert"
    >
      {{ problem }}
      <button
        ref="retryButton"
        type="button"
        :disabled="loading"
        @click="retryFilters"
      >
        Retry filters
      </button>
    </p>
    <div
      v-if="!current && !showingSummary"
      ref="menu"
      class="routes"
    >
      <template v-if="screen === 'home'">
        <h2>Start session</h2>
        <button
          v-if="preferences.last"
          class="button-primary repeat-selection"
          :disabled="!filtersReady || loading || savingSelection || resuming"
          @click="launch(preferences.last)"
        >
          <span>Repeat last selection</span>
          <small>{{ preferences.last.name }}</small>
        </button>
        <button
          class="button-primary"
          :disabled="loading || savingSelection"
          @click="configure(true)"
        >
          Review decks
        </button>
        <button
          class="button-primary"
          :disabled="loading || savingSelection"
          @click="screen = 'saved'"
        >
          Saved filters
        </button>
        <button
          class="button-primary"
          :disabled="loading || savingSelection"
          @click="configure(false)"
        >
          New learning objective
        </button>
      </template>
      <template v-else>
        <button
          :disabled="loading"
          @click="goHome"
        >
          Back
        </button>
        <h2
          ref="destination"
          tabindex="-1"
        >
          {{ screen === 'saved' ? 'Saved filters' : managing ? (originalFilter ? 'Edit filter' : 'Duplicate filter') : practice.review ? 'Review decks' : 'New learning objective' }}
        </h2>
        <p v-if="managing && screen === 'configure' && filtersReady">
          {{ filters?.describe() }}
        </p>
        <template v-if="screen === 'saved'">
          <p v-if="!preferences.saved.length">
            Save a filter before starting, while studying or after a session.
          </p>
          <div
            v-for="(item, i) in preferences.saved"
            :key="i"
            class="saved-row"
          >
            <form
              v-if="renaming && same(renaming.practice, item.practice)"
              @submit.prevent="changeSavedFilter(item, 'rename')"
            >
              <label>Filter name <input
                v-model="newName"
                :disabled="loading"
                required
              ></label>
              <button :disabled="loading || !newName.trim()">
                Save name
              </button>
              <button
                type="button"
                :disabled="loading"
                @click="renaming = undefined"
              >
                Cancel
              </button>
            </form>
            <template v-else>
              <button
                :disabled="!filtersReady || loading || resuming || !!renaming"
                @click="launch(item)"
              >
                {{ item.name }}
              </button>
              <button
                :disabled="loading || !!problem || !!renaming"
                @click="renaming = item; newName = item.name"
              >
                Rename
              </button>
              <button
                :disabled="loading || !!problem || !!renaming"
                @click="modifyFilter(item, false)"
              >
                Edit
              </button>
              <button
                :disabled="loading || !!problem || !!renaming"
                @click="modifyFilter(item, true)"
              >
                Duplicate
              </button>
              <button
                :disabled="loading || !!problem || !!renaming"
                @click="changeSavedFilter(item, 'delete')"
              >
                Delete
              </button>
            </template>
          </div>
        </template>
      </template>
    </div>
    <SaveFilter
      v-if="selection && (showingSummary || (!current && screen === 'home' && !savedName)) && !editing"
      :saved-name="savedName || undefined"
      :saving="savingSelection"
      :disabled="loading || !!problem"
      @save="saveSelection(selection)"
    />
    <div
      v-if="!current && !showingSummary"
      class="settings"
    >
      <p
        v-if="settingsLoading"
        role="status"
      >
        Loading session settings…
      </p>
      <div
        v-else-if="settingsError"
        role="alert"
      >
        <p>Could not load session settings.</p>
        <button
          type="button"
          @click="retrySettings"
        >
          Try again
        </button>
      </div>
      <template v-else>
        <p
          v-if="settingsRecovered"
          role="alert"
        >
          Saved session defaults were invalid and have been reset to 10 and 5.
        </p>
        <SessionFilters
          :key="previewRevision"
          ref="filters"
          v-model="practice"
          :configuring="screen === 'configure'"
          :disabled="loading || pendingCriteria"
          @ready="choicesReady"
          @change="clearEmptyResult"
        >
          <label
            v-if="screen === 'configure' && practice.objectives.length && !savedName && !managing"
            class="filter-save"
          >
            <input
              v-model="saveFilter"
              type="checkbox"
              :disabled="loading"
            >
            Save as filter
            <small>{{ filters?.describe() }}</small>
          </label>
          <div class="limits">
            <div class="setting">
              <label for="session-size">Session size</label>
              <input
                id="session-size"
                ref="sizeInput"
                v-model="size"
                type="number"
                inputmode="numeric"
                min="1"
                step="1"
                :disabled="loading"
                @input="settingsSaved = false"
              >
            </div>
            <div class="setting">
              <label for="minimum-new">Minimum new</label>
              <input
                id="minimum-new"
                v-model="minimumNew"
                type="number"
                inputmode="numeric"
                min="0"
                step="1"
                :disabled="loading"
                @input="settingsSaved = false"
              >
            </div>
            <button
              ref="saveDefaultsButton"
              type="button"
              class="save-defaults"
              :disabled="loading || settingsLoading || !defaultsChanged"
              aria-label="Save session defaults"
              title="Save session defaults"
              @click="saveDefaults"
            >
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              ><path d="M4 3h13l3 3v15H4z" /><path d="M8 3v6h8V3M8 21v-8h8v8" /></svg>
              <span class="visually-hidden">Save session defaults</span>
            </button>
          </div>
        </SessionFilters>
        <p
          v-if="validationError"
          role="alert"
          class="error"
        >
          {{ validationError }}
        </p>
      </template>
    </div>
    <div
      v-if="screen === 'configure' && !current && !showingSummary && !settingsError"
      class="actions"
    >
      <div
        v-if="filtersReady && filters"
        class="overview"
      >
        <strong aria-live="polite">{{ filters.summary }}</strong>
        <button
          type="button"
          :disabled="loading || !practice.objectives.length"
          aria-haspopup="dialog"
          @click="filters.preview()"
        >
          Preview
        </button>
      </div>
      <button
        :disabled="loading || !!problem || !filtersReady || !practice.objectives.length"
        @click="saveCriteria"
      >
        {{ managing ? 'Save filter' : 'Save without starting' }}
      </button>
      <button
        v-if="!managing && !pendingCriteria"
        ref="startButton"
        type="button"
        class="button-primary"
        :disabled="resuming || loading || saving || settingsLoading || !filtersReady || !practice.objectives.length"
        @click="start"
      >
        {{ error === 'start' && restricted ? 'Retry session' : queue ? 'Start a new session' : 'Start session' }}
      </button>
    </div>
    <p
      v-if="settingsSaved"
      role="status"
    >
      Session defaults saved.
    </p>
    <p
      v-if="loading"
      role="status"
    >
      {{ loadingMessage }}
    </p>
    <p
      v-if="error && !loading"
      role="alert"
      class="error"
    >
      {{ errorMessage }}
      <button
        v-if="errorMessage === languageError"
        ref="returnButton"
        type="button"
        @click="reset"
      >
        Return to Study
      </button>
    </p>
    <div
      v-else-if="queue && queue.length === 0"
      role="status"
      class="panel"
    >
      <p>{{ emptyMessage }}</p>
      <button
        v-if="noCards"
        type="button"
        class="button-primary"
        @click="emit('addNote')"
      >
        Add a note
      </button>
    </div>
    <div
      v-else-if="showingSummary && queue"
      ref="summary"
      role="status"
      tabindex="-1"
      class="summary"
    >
      <h3 :class="{ 'visually-hidden': pageHeader }">
        {{ ended ? 'Session ended' : 'Session complete' }}
      </h3>
      <div class="panel summary-panel">
        <p class="summary-result">
          You reviewed {{ reviewed }} of {{ queue.length }} cards.
        </p>
        <p v-if="reviewed < queue.length">
          {{ queue.length - reviewed }} {{ queue.length - reviewed === 1 ? 'card was' : 'cards were' }} not reviewed.
        </p>
      </div>
      <p class="visually-hidden">
        Again {{ counts.again }} · Hard {{ counts.hard }} · Good {{ counts.good }} · Easy {{ counts.easy }}
      </p>
      <dl
        class="grade-counts"
        aria-hidden="true"
      >
        <div
          v-for="value in (['again', 'hard', 'good', 'easy'] as const)"
          :key="value"
        >
          <dt>{{ value.charAt(0).toUpperCase() + value.slice(1) }}</dt>
          <dd>{{ counts[value] }}</dd>
        </div>
      </dl>
      <button
        type="button"
        class="button-primary"
        @click="reset"
      >
        Done
      </button>
    </div>
    <div
      v-else-if="queue"
      class="session"
    >
      <NoteEditPage
        v-if="editing && note"
        :services="services ?? null"
        :session-note-id="note.id"
        @finish="finishEdit"
      />
      <template v-else-if="current && note && sides && !ended">
        <p v-if="!pageHeader">
          Card {{ index + 1 }} of {{ queue.length }}
        </p>
        <Teleport
          defer
          :to="headerActionTarget"
          :disabled="!pageHeader"
        >
          <button
            type="button"
            class="end-session"
            title="End session"
            :disabled="saving"
            @click="end"
          >
            <svg
              aria-hidden="true"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
            <span class="visually-hidden">End session</span>
          </button>
        </Teleport>
        <article
          ref="flashcard"
          class="flashcard"
          :class="{ revealed }"
          :style="revealedHeight ? { minHeight: `${revealedHeight}px` } : undefined"
          :data-card-type="current.type"
          :aria-label="revealed ? 'Answer' : 'Prompt'"
        >
          <p class="face-label">
            <template v-if="current.form">
              {{ languageName(sides.prompt.code) }} · {{ objective(current) === 'gender' ? 'Gender' : cardTypeName(current.type) }}
            </template>
            <template v-else>
              {{ languageName(sides.prompt.code) }} → {{ languageName(sides.answer.code) }}
            </template>
          </p>
          <div class="face">
            <p
              v-if="revealed"
              ref="answer"
              tabindex="-1"
              class="answer"
              :lang="sides.answer.code"
            >
              {{ sides.answer.text }}
            </p>
            <p
              v-if="!revealed || objective(current) !== 'gender'"
              id="study-prompt"
              class="prompt"
              :lang="sides.prompt.code"
            >
              {{ current.form ? sides.prompt.text.split(' · ')[0] : sides.prompt.text }}
            </p>
            <small
              v-if="current.form && (!revealed || objective(current) !== 'gender') && sides.prompt.text.includes(' · ')"
              class="cue"
              :lang="sides.prompt.code"
            >{{ sides.prompt.text.split(' · ').slice(1).join(' · ') }}</small>
            <small
              v-if="revealed && sides.detail"
              class="detail"
            >{{ sides.detail }}</small>
          </div>
          <p
            v-if="revealed && note.context"
            class="context"
          >
            {{ note.context }}
          </p>
          <button
            v-if="!revealed"
            ref="revealButton"
            type="button"
            class="reveal-card"
            aria-describedby="study-prompt"
            :disabled="saving"
            @click="reveal"
          >
            Reveal answer
          </button>
        </article>
        <p
          v-if="sides.conflict || (current && reviewGrammar.has(current.noteId))"
          class="muted"
        >
          Check grammar · Edit note to review the word.
        </p>
        <div
          v-if="revealed"
          class="grading"
        >
          <p id="grade-question">
            How well did you remember?
          </p>
          <div
            ref="grades"
            class="grades"
            role="group"
            aria-labelledby="grade-question"
          >
            <button
              v-for="value in (['again', 'hard', 'good', 'easy'] as const)"
              :key="value"
              type="button"
              :data-grade="value"
              :disabled="saving"
              @click="grade(value)"
            >
              {{ value.charAt(0).toUpperCase() + value.slice(1) }}
            </button>
          </div>
          <p
            v-if="saving && !hiding"
            role="status"
          >
            Saving review…
          </p>
        </div>
        <footer
          class="card-actions"
          aria-label="Study actions"
        >
          <button
            type="button"
            :disabled="saving"
            @click="editNote"
          >
            Edit note
          </button>
          <button
            type="button"
            :disabled="saving"
            @click="hideCard('bury', $event)"
          >
            Bury for today
          </button>
          <button
            type="button"
            :disabled="saving"
            @click="hideCard('suspend', $event)"
          >
            Suspend
          </button>
          <SaveFilter
            v-if="selection"
            :saved-name="savedName || undefined"
            :saving="savingSelection"
            :disabled="loading || !!problem"
            @save="saveSelection(selection)"
          />
        </footer>
        <p
          v-if="hiding"
          role="status"
        >
          Saving…
        </p>
        <p
          v-if="saveError"
          role="alert"
          class="error"
        >
          {{ saveError }}
        </p>
      </template>
    </div>
    <p
      v-if="notice && queue"
      role="status"
    >
      {{ notice }}
    </p>
  </section>
</template>

<style scoped>
.study { display: flex; flex-direction: column; gap: var(--space-3); }
.study > * { margin: 0; }
.routes { display:grid; gap:var(--space-2); }
.routes h2 { margin:0; }
@media (min-width: 768px) {
  .routes > button { min-height: 52px; }
  .routes .repeat-selection { padding-block: var(--space-2); }
}
@media (width < 768px) {
  .routes .repeat-selection { padding-block: var(--space-1); }
}
.routes button { text-align:left; overflow-wrap:anywhere; min-width:0; }
.routes small,.filter-save small { display:block; font-weight:400; }
.routes .repeat-selection { flex-direction:column; align-items:center; text-align:center; gap:0; }
.repeat-selection span { white-space:nowrap; }
.repeat-selection small { max-width:100%; }
.saved-row { display:flex; flex-wrap:wrap; gap:var(--space-2); }
.saved-row > :first-child { flex:1 1 12rem; overflow-wrap:anywhere; min-width:0; }
.filter-save { display:block; overflow-wrap:anywhere; padding-block:var(--space-2); }
.filter-save small { color:var(--color-ink-muted); }
.filter-save input { width:1.2rem; height:1.2rem; vertical-align:middle; }
.settings { display: flex; flex-direction: column; gap: var(--space-3); }
.settings > * { margin: 0; }
.limits { display:grid; grid-template-columns:minmax(0, 1fr) auto; gap:var(--space-2); padding:var(--space-2); border:1px solid var(--color-line); border-radius:var(--radius-lg); background:var(--color-surface); }
.setting { display:flex; align-items:center; gap:6px; font-size:var(--text-sm); }
.setting input { width:4rem; text-align:center; padding:4px; }
.save-defaults { grid-column:2; grid-row:1 / 3; align-self:center; min-width:44px; min-height:44px; display:grid; place-items:center; padding:8px; }
.end-session {
  width: 44px; min-height: 44px; padding: 0; display: grid; place-items: center;
  background: transparent; border: 0; color: var(--color-ink);
}
.end-session:hover { background: var(--color-surface-muted); }
/* Reserve the space below the card for grades without overlaying long answers. */
.session:has(.card-actions) {
  --page-top: var(--space-4);
  min-height: calc(100dvh - var(--header-height) - var(--page-top) - var(--space-6)
    - env(safe-area-inset-top) - env(safe-area-inset-bottom));
}
@media (min-width: 768px) {
  .session:has(.card-actions) { --page-top: var(--space-6); }
}
.session .card-actions {
  margin-top: auto; padding-top: var(--space-2); border-top: 1px solid var(--color-line);
  display: grid; grid-template-columns: 1fr 1.4fr 1fr 1fr; align-items: center;
  color: var(--color-ink-muted); font-size: 0.8125rem; text-align: center;
}
.card-actions .filter-save { padding: 0; min-width: 0; }
.card-actions :deep(button) {
  width: 100%; min-height: 44px; padding: var(--space-1); border: 0;
  background: transparent; color: inherit; font-size: inherit; font-weight: 500;
}
.card-actions :deep(button:hover) { background: var(--color-surface-muted); }
@media (max-width: 23rem) {
  .session .card-actions { grid-template-columns: 1fr 1fr; }
}
.actions { display:grid; background:var(--color-bg); padding-bottom:var(--space-2); }
.overview { display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:var(--text-sm); }
.overview button { padding:0; min-height:44px; border:none; background:none; text-decoration:underline; }
@media (max-width:767px) and (min-height:560px) {
  .actions { position:sticky; bottom:calc(var(--tabs-height) + env(safe-area-inset-bottom) + 1px); z-index:2; box-shadow:0 -6px 10px var(--color-bg); }
  .study :deep(.practice :is(button,input)) { scroll-margin-bottom:200px; }
}
.actions .button-primary { width: 100%; }
.error { color: var(--color-danger); font-weight: 600; }
.session { display: flex; flex-direction: column; gap: var(--space-3); }
.session > * { margin: 0; }
.flashcard {
  position: relative; box-sizing: border-box; display: flex; flex-direction: column; min-height: min(56dvh, 460px);
  padding: var(--space-5);
  background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius-lg);
}
.flashcard:not(.revealed) { padding-bottom: calc(var(--space-5) * 2 + 1.2em); }
.flashcard.revealed { background: var(--color-surface-muted); }
.reveal-card { position: absolute; inset: 0; width: 100%; height: 100%; display: flex; align-items: flex-end; justify-content: center; padding: var(--space-5); border: 0; border-radius: inherit; background: transparent; color: var(--color-ink-muted); }
.reveal-card:focus-visible { outline: 3px solid var(--color-brand); outline-offset: 3px; }
.face-label {
  color: var(--color-ink-muted); font-size: var(--text-xs); font-weight: 600;
  letter-spacing: 0.08em; text-transform: uppercase;
}
.face { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: var(--space-2); text-align: center; }
.face > * { margin: 0; }
.prompt { font-size: var(--text-card); line-height: 1.15; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.cue, .detail {
  font-size: var(--text-lg); color: var(--color-ink-muted); font-weight:400;
}
.prompt,.answer { font-weight:600; }
.answer { outline-offset:6px; border-radius:4px; font-size: var(--text-card); line-height: 1.15; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.context { padding-top: var(--space-3); border-top: 1px solid var(--color-line); font-size: var(--text-sm); color: var(--color-ink-muted); }
.grading { display: flex; flex-direction: column; gap: var(--space-2); }
.grading > * { margin: 0; }
.grading > p:first-child { font-weight: 600; }
.grades { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--space-2); }
.grades button { padding: 0; }
[data-grade="again"] { background: var(--color-danger-soft); border-color: var(--color-danger-soft); color: var(--color-danger); }
[data-grade="hard"] { background: var(--color-caution-soft); border-color: var(--color-caution-soft); color: var(--color-caution); }
[data-grade="good"] { background: var(--color-brand); border-color: var(--color-brand); color: var(--color-on-brand); }
[data-grade="easy"] { background: var(--color-accent); border-color: var(--color-accent); }
.summary { display: flex; flex-direction: column; gap: var(--space-3); outline: none; }
.summary > * { margin: 0; }
.summary-panel { background: var(--color-brand); border-color: var(--color-brand); color: var(--color-on-brand); }
.summary-result { font-size: var(--text-xl); line-height: 1.2; }
.grade-counts { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--space-2); margin: 0; }
.grade-counts div { display: flex; flex-direction: column-reverse; padding: var(--space-3); border-radius: var(--radius-md); background: var(--color-surface-muted); }
.grade-counts dd { margin: 0; font-size: var(--text-xl); line-height: 1.2; }
.grade-counts dt { color: var(--color-ink-muted); font-size: var(--text-sm); }
</style>
