<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef, watch, watchEffect } from 'vue'
import { type Deck, type Card, type Grade, type Note } from '../core/model'
import { ReplayError } from '../core/events'
import { useRouter } from 'vue-router'
import ListRow from '../shared/ui/ListRow.vue'
import { defaultPractice, objectives, selectPractice } from '../core/selection/practice'
import RunningSession from './RunningSession.vue'
import StudyHome from './StudyHome.vue'
import StudyFilterList from './StudyFilterList.vue'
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
import { loadPractice, generateForStart, changeCardVisibility, gradeCard, ReviewClockError, loadSessionSettings, loadStudySnapshot } from '../modules/study'
import { servicesKey } from './providers'
import { pageHeaderKey } from '../shared/ui/pageHeader'
import { reportError } from '../shared/reportError'

defineProps<{ resuming?: boolean }>()
const services = inject(servicesKey)
const queue = shallowRef<readonly Card[] | null>(null)
const notes = shallowRef(new Map<string, Note>())
const decks = shallowRef(new Map<string, Deck>())
const index = ref(0)
const revealed = ref(false)
const saving = ref(false)
defineExpose({ saving: computed(() => saving.value || loading.value || savingSelection.value), refreshAfterResume })
const editing = ref(false)
const hiding = ref(false)
const notice = ref('')
const saveError = ref('')
const loading = ref(false)
const error = ref<'start' | null>(null)
const languageError = 'Could not load card languages.'
const running = ref<InstanceType<typeof RunningSession>>()
const returnButton = ref<HTMLButtonElement>()
const errorMessage = ref('Could not start your session. Please try again.')
const loadingMessage = ref('Preparing your session…')
const settingsLoading = ref(true)
const settingsError = ref(false)
const settingsRecovered = ref(false)
const filters = ref<InstanceType<typeof SessionFilters>>()
const practice = ref(defaultPractice())
const router = useRouter()
const screen = computed(() => {
  switch (router.currentRoute.value.name) {
    case 'study-filters': return 'saved'
    case 'study-decks': return 'decks'
    case 'study-objective': return 'configure'
    default: return 'home'
  }
})
function describeRow(item: Selection) {
  const count = filters.value?.questions(item.practice) ?? 0
  const labels = (Object.keys(objectives) as (keyof typeof objectives)[]).filter(key => item.practice.objectives.includes(key)).map(key => objectives[key]).join(', ')
  return { ...item, count, detail: labels + ' · ' + count + (count === 1 ? ' question' : ' questions') }
}
const last = computed(() => preferences.value.last && describeRow(preferences.value.last))
const savedRows = computed(() => preferences.value.saved.map(describeRow))
const deckRows = computed(() => filters.value?.deckChoices.map(describeRow) ?? [])
const filterName = ref<string>()
const draftName = () => filterName.value?.trim() || filters.value!.describe()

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
  else if (current.value) (revealed.value ? running.value?.answer : running.value?.revealButton)?.focus()
  else (destination.value ?? menu.value?.querySelector<HTMLElement>('button:enabled, a'))?.focus()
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
  filterName.value = undefined
  saveFilter.value = false
  void router.push({ name: 'study-objective' })
  practice.value = { ...normalise(item.practice), review: false }
  originalFilter.value = duplicate ? undefined : item
  managing.value = true
}

async function saveCriteria() {
  if (!filters.value || loading.value) return
  loading.value = true
  loadingMessage.value = 'Saving filter…'
  const saved = await replace(originalFilter.value, { name: saveFilter.value ? draftName() : filters.value.describe(), practice: normalise(practice.value) })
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
  originalFilter.value = undefined
  managing.value = false
  void router.push({ name: 'study-filters' })
}
const saveFilter = ref(false)
const selection = ref<Selection>()
const renaming = ref<Selection>()
const newName = ref('')
const savedName = computed(() => practice.value.objectives.length &&
  preferences.value.saved.find(item => same(item.practice, practice.value))?.name)
const selectionName = computed(() => {
  const criteria = selection.value?.practice
  return criteria && preferences.value.saved.find(item => same(item.practice, criteria))?.name
})
const menu = ref<HTMLElement>()
const destination = ref<HTMLHeadingElement>()

// Study and Suspended cards share a menu mode but leaving either ends the queue.
watch(() => router.currentRoute.value.name, () => {
  if (queue.value?.length) void reset(false)
})
watch(screen, (next, previous) => {
  if (next === 'home' && router.currentRoute.value.name === 'study') goHome()
  if (previous === 'configure' && managing.value) {
    managing.value = false
    originalFilter.value = undefined
    practice.value = defaultPractice()
  }
  if (next !== 'saved') renaming.value = undefined
  if (previous === 'configure' && next !== 'configure') {
    clearEmptyResult()
    if (pendingCriteria.value) cancelPending()
    pendingCriteria.value = false
    error.value = null
  }
  if (!pageHeader && error.value !== 'start') destination.value?.focus()
}, { flush: 'post' })

async function launch(item: Selection) {
  if (!filtersReady.value || loading.value || savingSelection.value) return
  managing.value = false
  originalFilter.value = undefined
  practice.value = normalise(item.practice)
  saveFilter.value = false
  filterName.value = undefined
  selection.value = undefined
  await nextTick()
  await start()
  if (!current.value) {
    practice.value.review = false
    await router.push({ name: 'study-objective' })
    await nextTick()
    if (document.activeElement === document.body) startButton.value?.focus()
  }
}

function goHome() {
  if (router.currentRoute.value.name !== 'study') void router.push({ name: 'study' })
  if (pendingCriteria.value) cancelPending()
  pendingCriteria.value = false
  message.value = ''
  renaming.value = undefined
  clearEmptyResult()
  error.value = null
  if (!pageHeader) void nextTick(() => menu.value?.querySelector<HTMLElement>('button:enabled, a')?.focus())
}
const reviewGrammar = shallowRef(new Set<string>())
const words = shallowRef<ReadonlyMap<string, Lexeme>>(new Map())
const restricted = computed(() => {
  const { decks, tags, objectives } = practice.value
  return !!(practice.value.wordTypes?.length || decks.length || tags.length || objectives.length !== 2 ||
    !objectives.includes('recognition') || !objectives.includes('production'))
})
const filtersReady = ref(false)
const savedSettings = ref({ size: 10, minimumNew: 5 })
const emptyMessage = ref('')
const noCards = ref(false)
const counts = ref<Record<Grade, number>>({ again: 0, hard: 0, good: 0, easy: 0 })
const reviewed = computed(() => Object.values(counts.value).reduce((total, count) => total + count, 0))
const ended = ref(false)
const startButton = ref<HTMLButtonElement | null>(null)
const revealedHeight = ref(0)
const summary = ref<HTMLElement | null>(null)
const emit = defineEmits<{ reviewed: [], addNote: [] }>()
const skippedGrammar = reactive(new Set<string>())
const unreviewed = computed(() => (queue.value?.length ?? 0) - reviewed.value - skippedGrammar.size)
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

const studying = computed(() => !!current.value && !ended.value)
watch(studying, active => {
  if (active) services?.value?.sync?.sessionStarted()
  else services?.value?.sync?.sessionEnded()
})
onUnmounted(() => {
  if (studying.value) services?.value?.sync?.sessionEnded()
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
    if (screen.value === 'configure') (startButton.value?.disabled ? destination.value : startButton.value)?.focus()
    else menu.value?.querySelector<HTMLElement>('button:enabled, a')?.focus()
  }
}

async function retrySettings() {
  focusWhenReady = true
  await loadSettings()
}

onMounted(loadSettings)

async function start() {
  if (!practice.value.objectives.length || !filtersReady.value) return
  if (loading.value || saving.value || settingsLoading.value || settingsError.value) return
  const settings = savedSettings.value
  loading.value = true
  error.value = null
  message.value = ''
  loadingMessage.value = 'Preparing your session…'
  errorMessage.value = 'Could not start your session. Please try again.'
  notice.value = ''
  emptyMessage.value = ''
  noCards.value = false
  skippedGrammar.clear()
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
      selection.value = { name: savedName.value || (saveFilter.value ? draftName() : filters.value!.describe()), practice: normalise(practice.value) }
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
    running.value?.revealButton?.focus()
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
  if (current.value) running.value?.revealButton?.focus()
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
    for (const card of queue.value.slice(index.value)) {
      if (card.noteId === saved.note.id && card.form?.lexemeId === saved.retiredLexeme) skippedGrammar.add(card.id)
    }
    if (current.value && skippedGrammar.has(current.value.id)) {
      editing.value = false
      return advance()
    }
  }
  editing.value = false
  await nextTick()
  if (revealed.value) running.value?.answer?.focus()
  else running.value?.revealButton?.focus()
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
  if (document.activeElement === document.body) running.value?.grades?.querySelector<HTMLElement>(`[data-grade="${value}"]`)?.focus()
}

async function flip() {
  if (saving.value) return
  revealedHeight.value = running.value?.flashcard?.getBoundingClientRect().height ?? 0
  revealed.value = !revealed.value
  await nextTick()
  const face = revealed.value ? running.value?.answer : running.value?.revealButton
  face?.focus({ preventScroll: true })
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

async function reset(navigate = true) {
  editing.value = false
  error.value = null
  skippedGrammar.clear()
  queue.value = null
  notes.value = new Map()
  decks.value = new Map()
  index.value = 0
  counts.value = { again: 0, hard: 0, good: 0, easy: 0 }
  ended.value = false
  revealed.value = false
  revealedHeight.value = 0
  saveError.value = ''
  practice.value = defaultPractice()
  saveFilter.value = false
  filterName.value = undefined
  if (navigate) goHome()
  focusWhenReady = navigate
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
      <StudyHome
        v-if="screen === 'home'"
        :last="last"
        :detail="last?.detail"
        :disabled="!last?.count || !filtersReady || loading || savingSelection || resuming"
        @launch="launch"
      />
      <template v-else>
        <h2
          ref="destination"
          :class="{ 'visually-hidden': pageHeader && !managing }"
          tabindex="-1"
        >
          {{ screen === 'decks' ? 'Select a deck' : screen === 'saved' ? 'Saved filters' : managing ? (originalFilter ? 'Edit filter' : 'Duplicate filter') : practice.review ? 'Review decks' : 'New learning objective' }}
        </h2>
        <p v-if="managing && screen === 'configure' && filtersReady">
          {{ filters?.describe() }}
        </p>
        <div
          v-if="screen === 'decks' && filtersReady"
          class="rows"
        >
          <p v-if="!deckRows.length">
            No decks available.
          </p>
          <ListRow
            v-for="row in deckRows"
            :key="row.practice.decks[0]"
            :title="row.name"
            :detail="row.detail"
            cue="start"
            :disabled="!row.count || loading || resuming"
            @click="launch(row)"
          />
        </div>
        <StudyFilterList
          v-if="screen === 'saved'"
          v-model:renaming="renaming"
          v-model:new-name="newName"
          :saved="savedRows"
          :loading="loading"
          :filters-ready="filtersReady"
          :resuming="resuming"
          :problem="!!problem"
          @launch="launch"
          @modify="modifyFilter"
          @change="changeSavedFilter"
        />
      </template>
    </div>
    <SaveFilter
      v-if="selection && (showingSummary || (!current && screen === 'home' && !selectionName)) && !editing"
      :saved-name="selectionName"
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
          <label v-if="saveFilter && !savedName && !managing && screen === 'configure'">
            Filter name
            <input
              :value="filterName ?? filters?.describe()"
              :disabled="loading"
              @input="filterName = ($event.target as HTMLInputElement).value"
            >
          </label>
        </SessionFilters>
      </template>
    </div>
    <button
      v-if="screen === 'configure' && filtersReady && filters?.emptyLibrary && !current && !showingSummary"
      @click="emit('addNote')"
    >
      Add a note
    </button>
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
          Preview questions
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
        :disabled="resuming || loading || saving || settingsLoading || !filtersReady || !filters?.available || !practice.objectives.length"
        @click="start"
      >
        {{ error === 'start' && restricted ? 'Retry session' : queue ? 'Start a new session' : 'Start session' }}
      </button>
    </div>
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
        @click="reset()"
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
        <p v-if="unreviewed">
          {{ unreviewed }} {{ unreviewed === 1 ? 'card was' : 'cards were' }} not reviewed.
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
        @click="reset()"
      >
        Done
      </button>
    </div>
    <div
      v-else-if="queue && editing && note"
      class="session"
    >
      <NoteEditPage
        v-if="editing && note"
        :services="services ?? null"
        :session-note-id="note.id"
        @finish="finishEdit"
      />
    </div>
    <RunningSession
      v-else-if="queue && current && note && sides && !ended"
      ref="running"
      :current="current"
      :sides="sides"
      :index="index"
      :total="queue.length"
      :revealed="revealed"
      :revealed-height="revealedHeight"
      :saving="saving"
      :hiding="hiding"
      :save-error="saveError"
      :needs-review="reviewGrammar.has(current.noteId)"
      @end="end"
      @flip="flip"
      @edit="editNote"
      @grade="grade"
      @hide="hideCard"
    >
      <SaveFilter
        v-if="selection"
        :saved-name="selectionName"
        :saving="savingSelection"
        :disabled="loading || !!problem"
        @save="saveSelection(selection)"
      />
    </RunningSession>
    <p
      v-if="queue && (notice || skippedGrammar.size)"
      role="status"
    >
      {{ notice }}
      <span v-if="skippedGrammar.size">
        Skipped {{ skippedGrammar.size }} grammar {{ skippedGrammar.size === 1 ? 'question' : 'questions' }}.
      </span>
    </p>
  </section>
</template>

<style scoped>
.study { display: flex; flex-direction: column; gap: var(--space-3); }
.study > * { margin: 0; }
.routes { display:grid; gap:var(--space-2); }
.filter-save { display:block; overflow-wrap:anywhere; padding-block:var(--space-2); }
.filter-save small { color:var(--color-ink-muted); }
.filter-save input { width:1.2rem; height:1.2rem; vertical-align:middle; }
.settings { display: flex; flex-direction: column; gap: var(--space-3); }
.settings > * { margin: 0; }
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
.summary { display: flex; flex-direction: column; gap: var(--space-3); outline: none; }
.summary > * { margin: 0; }
.summary-panel { background: var(--color-brand); border-color: var(--color-brand); color: var(--color-on-brand); }
.summary-result { font-size: var(--text-xl); line-height: 1.2; }
.grade-counts { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--space-2); margin: 0; }
.grade-counts div { display: flex; flex-direction: column-reverse; padding: var(--space-3); border-radius: var(--radius-md); background: var(--color-surface-muted); }
.grade-counts dd { margin: 0; font-size: var(--text-xl); line-height: 1.2; }
.grade-counts dt { color: var(--color-ink-muted); font-size: var(--text-sm); }
</style>
