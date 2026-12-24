<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, ref, shallowRef, watchEffect } from 'vue'
import { cardTypeName, cardSides, languageName, type Deck, type Card, type Grade, type Note } from '../core/model'
import { ReplayError } from '../core/events'
import { emptyFilter } from '../core/selection/filters'
import SessionFilters from './SessionFilters.vue'
import { selectSession } from '../core/selection'
import NoteEditPage from '../modules/note-edit/NoteEditPage.vue'
import type { NoteSnapshot } from '../modules/note-edit'
import { changeCardVisibility, gradeCard, ReviewClockError, loadSessionSettings, loadStudySnapshot, saveSessionSettings } from '../modules/study'
import { servicesKey } from './providers'
import { headerActionTarget, pageHeaderKey } from './pageHeader'
import { reportError } from '../shared/reportError'

defineProps<{ resuming?: boolean }>()
const services = inject(servicesKey)
const queue = shallowRef<readonly Card[] | null>(null)
const notes = shallowRef(new Map<string, Note>())
const decks = shallowRef(new Map<string, Deck>())
const index = ref(0)
const revealed = ref(false)
const saving = ref(false)
defineExpose({ saving, clearEmptyResult })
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
const filterToggle = ref<HTMLInputElement>()
const filtering = ref(false)
const filter = ref(emptyFilter())
const filtersReady = ref(false)
const size = ref('10')
const minimumNew = ref('5')
const validationError = ref('')
const settingsSaved = ref(false)
const emptyMessage = ref('')
const noCards = ref(false)
const counts = ref<Record<Grade, number>>({ again: 0, hard: 0, good: 0, easy: 0 })
const reviewed = computed(() => Object.values(counts.value).reduce((total, count) => total + count, 0))
const ended = ref(false)
const startButton = ref<HTMLButtonElement | null>(null)
const revealButton = ref<HTMLButtonElement | null>(null)
const grades = ref<HTMLElement | null>(null)
const summary = ref<HTMLElement | null>(null)
const emit = defineEmits<{ reviewed: [], addNote: [] }>()
const current = computed(() => queue.value?.[index.value])
function resolveCard(card: Card) {
  const item = notes.value.get(card.noteId)
  return cardSides(card, item, item && decks.value.get(item.deckId))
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
  pageHeader.title = showingSummary.value ? (ended.value ? 'Session ended' : 'Session complete') : null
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
  } catch (cause) {
    reportError('Load session settings', cause)
    settingsError.value = true
  } finally {
    settingsLoading.value = false
  }
}

async function retrySettings() {
  await loadSettings()
  if (!settingsError.value) {
    await nextTick()
    startButton.value?.focus()
  }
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
  if (loading.value || saving.value || settingsLoading.value || settingsError.value) return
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
    settingsSaved.value = true
  } catch (cause) {
    reportError('Save session settings', cause)
    error.value = 'defaults'
  } finally {
    loading.value = false
  }
}

async function start() {
  if (filtering.value && !filtersReady.value) return
  if (loading.value || saving.value || settingsLoading.value || settingsError.value) return
  settingsSaved.value = false
  const settings = selectedSettings()
  if (!settings) return
  loading.value = true
  error.value = null
  loadingMessage.value = 'Preparing your session…'
  errorMessage.value = 'Could not start your session. Please try again.'
  notice.value = ''
  emptyMessage.value = ''
  noCards.value = false
  queue.value = null
  try {
    if (!services?.value) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    const { decks: sources, tags, targets, bases, types, grammar } = filter.value
    const restricted = filtering.value && (sources.length || tags.length || targets.length ||
      bases.length || types.length || Object.values(grammar).some(Boolean))
    const snapshot = await loadStudySnapshot(services.value, restricted ? filter.value : undefined)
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
    } else if (restricted && !snapshot.notes.length) {
      emptyMessage.value = 'No notes match these filters.'
    } else if (restricted && !snapshot.cards.length) {
      emptyMessage.value = 'No eligible cards for these notes. Check the session filters, Settings and hidden cards.'
    } else if (!snapshot.cards.length && snapshot.matchingCards.length) {
      emptyMessage.value = 'All matching cards are buried for today or suspended.'
    } else if (!snapshot.cards.length && snapshot.hasStoredCards) {
      emptyMessage.value = 'No cards match your settings. Check active languages and card types in Data → Settings.'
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
    saveError.value = ''
    queue.value = cards
  } catch (cause) {
    if (cause instanceof ReplayError && ['invalidDeck', 'deckLanguageChange', 'invalidCardAddition'].includes(cause.reason)) {
      errorMessage.value = languageError
    }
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
  revealed.value = false
  emit('reviewed')
  await nextTick()
  if (current.value) revealButton.value?.focus()
  else summary.value?.focus()
}

function editNote() {
  notice.value = saveError.value = ''
  editing.value = true
}

async function finishEdit(saved?: { note: NoteSnapshot, deck: Deck }) {
  if (saved) {
    const { note: updated, deck } = saved
    decks.value = new Map(decks.value).set(deck.id, deck)
    notes.value = new Map(notes.value).set(updated.id, { ...updated, tags: [...updated.tags] })
    notice.value = 'Note saved.'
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
  revealed.value = true
  await nextTick()
  answer.value?.focus()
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
  saveError.value = ''
  await nextTick()
  if (filtering.value) filterToggle.value?.focus()
  else startButton.value?.focus()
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
    <div
      v-if="!current && !showingSummary"
      class="panel settings"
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
        <div class="setting">
          <label for="session-size">Session size <span class="muted">Due and new cards</span></label>
          <input
            id="session-size"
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
          <label for="minimum-new">Minimum new cards <span class="muted">Included in the size</span></label>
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
        <div class="form-panel">
          <label class="check-choice">
            <input
              ref="filterToggle"
              v-model="filtering"
              type="checkbox"
              :disabled="loading"
              @change="clearEmptyResult"
            >
            Filter this session
          </label>
          <SessionFilters
            v-if="filtering"
            v-model="filter"
            :disabled="loading"
            @ready="filtersReady = $event"
            @change="clearEmptyResult"
          />
        </div>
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
      v-if="!current && !showingSummary && !settingsError"
      class="actions"
    >
      <button
        ref="startButton"
        type="button"
        class="button-primary"
        :disabled="resuming || loading || saving || settingsLoading || (filtering && !filtersReady)"
        @click="start"
      >
        {{ error === 'start' && filtering ? 'Retry session' : queue ? 'Start a new session' : 'Start session' }}
      </button>
      <button
        type="button"
        :disabled="loading || settingsLoading"
        @click="saveDefaults"
      >
        Save session defaults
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
      v-else-if="error"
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
      <p class="muted">
        Session started with {{ queue.length }} {{ queue.length === 1 ? 'card' : 'cards' }}.
      </p>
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
            class="button-small"
            :disabled="saving"
            @click="end"
          >
            End session
          </button>
        </Teleport>
        <article
          class="flashcard"
          :class="{ back: revealed }"
          :aria-label="revealed ? 'Back of card' : 'Front of card'"
        >
          <p class="face-label">
            <template v-if="current.form">
              {{ languageName(sides.prompt.code) }} · {{ cardTypeName(current.type) }}
            </template>
            <template v-else>
              {{ languageName(sides.prompt.code) }} → {{ languageName(sides.answer.code) }}
            </template>
          </p>
          <div class="face">
            <p
              class="prompt"
              :lang="sides.prompt.code"
            >
              {{ sides.prompt.text }}
            </p>
            <template v-if="revealed">
              <p
                ref="answer"
                tabindex="-1"
                class="answer"
                :lang="sides.answer.code"
              >
                {{ sides.answer.text }}
              </p>
            </template>
          </div>
          <p
            v-if="revealed && note.context"
            class="context"
          >
            {{ note.context }}
          </p>
        </article>
        <button
          v-if="!revealed"
          ref="revealButton"
          type="button"
          class="button-primary"
          :disabled="saving"
          @click="reveal"
        >
          Reveal answer
        </button>
        <div
          v-else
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
        <div class="card-actions">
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
        </div>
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
.settings { display: flex; flex-direction: column; gap: var(--space-3); }
.settings > * { margin: 0; }
.setting { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
.setting + .setting { padding-top: var(--space-3); border-top: 1px solid var(--color-line); }
.setting label { font-size: var(--text-md); }
.setting label .muted { display: block; font-weight: 400; }
.setting input { width: 6rem; text-align: center; font-size: var(--text-lg); font-weight: 600; }
.card-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.actions { display: grid; gap: var(--space-2); }
.actions .button-primary { width: 100%; }
.error { color: var(--color-danger); font-weight: 600; }
.session { display: flex; flex-direction: column; gap: var(--space-3); }
.session > * { margin: 0; }
.flashcard {
  display: flex; flex-direction: column; min-height: min(56dvh, 460px);
  padding: var(--space-5);
  background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius-lg);
}
.flashcard.back { background: var(--color-surface-muted); }
.face-label {
  color: var(--color-ink-muted); font-size: var(--text-xs); font-weight: 600;
  letter-spacing: 0.08em; text-transform: uppercase;
}
.face { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: var(--space-2); text-align: center; }
.face > * { margin: 0; }
.prompt { font-size: var(--text-card); line-height: 1.15; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.flashcard.back .prompt { font-size: var(--text-lg); }
.answer { font-size: var(--text-card); line-height: 1.15; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.context { padding-top: var(--space-3); border-top: 1px solid var(--color-line); font-size: var(--text-sm); }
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
