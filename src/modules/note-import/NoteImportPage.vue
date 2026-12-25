<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { addNotes } from '../capture'
import type { CaptureServices } from '../capture'
import { cleaningRules } from '../../core/lexicon'
import type { Lexicon } from '../../core/ports/Lexicon'
import { checkImport, type LinkPreview } from './linking'
import { planImport, swapLanguages } from './index'
import type { ImportRow } from './index'
import LanguageChoices from '../../shared/LanguageChoices.vue'
import { DeckConflict, StaleDeckError, deckNameTaken } from '../../core/storage'
import { languages, languageName, samePair, validPair, DEFAULT_DECK_ID, type Deck, type DefaultCardType, type LanguagePair, type Note } from '../../core/model'
import { reportError } from '../../shared/reportError'

type Delimiter = ',' | '\t' | ';'
interface FileData { layout: 'simple' | 'app'; delimiter: Delimiter; ignoredColumns: string[]; headerPair?: LanguagePair; rows: ImportRow[] }
const props = defineProps<{
  services: (CaptureServices & { lexicon?: Lexicon }) | null
  decodeNoteFile: (bytes: Uint8Array) => string
  readNoteFile: (text: string, delimiter?: Delimiter) => FileData
}>()
const bytes = ref<Uint8Array | null>(null)
const file = ref<FileData | null>(null)
const existing = ref<readonly Note[]>([])
const decks = shallowRef<readonly Deck[]>([])
const destination = ref<string>(DEFAULT_DECK_ID)
const newName = ref('')
const selectedDeck = computed(() => decks.value.find(deck => deck.id === destination.value))
const creatingDeck = computed(() => !selectedDeck.value && (!destination.value || destination.value === DEFAULT_DECK_ID))
const cardTypes = ref<DefaultCardType[]>(['recognition', 'production'])
const invalidName = computed(() => !destination.value && (!newName.value.trim() || deckNameTaken(decks.value, newName.value)))
const deckLanguage = ref<LanguagePair | null>(null)
const language = ref<LanguagePair>({ targetLanguageCode: '', baseLanguageCode: '' })
const state = ref<'idle' | 'reading' | 'preview' | 'saving' | 'saved' | 'error'>('idle')
const message = ref('')
const result = ref({ added: 0, linked: undefined as number | undefined, duplicates: 0, problems: 0 })
const batchTags = ref('')
const ignoreGrammar = ref(false)
const reversedGrammar = computed(() => file.value?.headerPair && samePair(swapLanguages(file.value.headerPair), language.value) && file.value.rows.some(row => row.compact))
const plan = computed(() => preview.value?.plan ?? (file.value ? planImport(file.value.rows, existing.value, validPair(language.value) ? language.value : null, file.value.headerPair, ignoreGrammar.value) : null))
onBeforeRouteLeave(() => state.value !== 'saving')

const online = ref(navigator.onLine)
const preview = shallowRef<LinkPreview>()
const checking = ref(false)
const failed = ref(false)
const checkbox = ref<HTMLInputElement>()
const confirmButton = ref<HTMLButtonElement>()
const resultPanel = ref<HTMLElement>()
const picker = ref<HTMLInputElement>()
const nameInput = ref<HTMLInputElement>()
const delimiterSelect = ref<HTMLSelectElement>()
let request: AbortController | undefined

function cancelCheck() {
  request?.abort()
  request = undefined
  checking.value = false
  failed.value = false
  preview.value = undefined
}

function disconnect() {
  const focused = document.activeElement === checkbox.value
  online.value = false
  cancelCheck()
  if (focused) void nextTick(() => confirmButton.value?.focus())
}

function reconnect() {
  online.value = true
}

watch(ignoreGrammar, cancelCheck, { flush: 'sync' })
watch(language, () => { ignoreGrammar.value = false; cancelCheck() }, { flush: 'sync' })
watch(state, (value, previous) => {
  if (value === 'preview' && previous === 'reading') {
    if (invalidName.value) nameInput.value?.focus()
    else delimiterSelect.value?.focus()
  }
  if (value === 'error' || value === 'idle') picker.value?.focus()
}, { flush: 'post' })
window.addEventListener('offline', disconnect)
window.addEventListener('online', reconnect)
onUnmounted(() => {
  cancelCheck()
  window.removeEventListener('offline', disconnect)
  window.removeEventListener('online', reconnect)
})

async function toggleLinks() {
  cancelCheck()
  if (!checkbox.value?.checked || !online.value || !props.services?.lexicon || !plan.value) return
  request = new AbortController()
  const { signal } = request
  checking.value = true
  try {
    const checked = await checkImport(plan.value, language.value.targetLanguageCode, props.services.lexicon, signal)
    if (signal.aborted) return
    if (checked === 'offline') disconnect()
    else if (checked === 'unavailable') failed.value = true
    else preview.value = checked
  } catch (error) {
    if (signal.aborted) return
    reportError('Check words for import', error)
    failed.value = true
  } finally {
    if (!signal.aborted) checking.value = false
  }
}

async function read(delimiter?: Delimiter) {
  if (!bytes.value || !props.services) return false
  cancelCheck()
  state.value = 'reading'
  let notes: readonly Note[]
  let currentLanguage: LanguagePair | null
  try {
    const library = await props.services.storage.readLibrary()
    notes = library.notes
    decks.value = library.decks
    if (destination.value && destination.value !== DEFAULT_DECK_ID && !selectedDeck.value) {
      destination.value = DEFAULT_DECK_ID
      message.value = 'Deck unavailable. Check the deck and name.'
      state.value = 'error'
      return false
    }
    currentLanguage = selectedDeck.value ?? null
  } catch (error) {
    reportError('Load notes for import', error)
    message.value = 'Could not load notes. Please try again.'
    state.value = 'error'
    return false
  }
  try {
    const parsed = props.readNoteFile(props.decodeNoteFile(bytes.value), delimiter)
    const pair = parsed.headerPair
    if (pair && currentLanguage && !samePair(pair, currentLanguage) && !samePair(swapLanguages(pair), currentLanguage)) {
      message.value = `Expected ${languageName(currentLanguage.targetLanguageCode)} and ${languageName(currentLanguage.baseLanguageCode)}. Found ${languageName(pair.targetLanguageCode)} and ${languageName(pair.baseLanguageCode)}. Choose a file with the deck languages.`
      state.value = 'error'
      return false
    }
    existing.value = notes.filter(note => note.deckId === destination.value)
    deckLanguage.value = currentLanguage
    file.value = parsed
    language.value = currentLanguage ? { targetLanguageCode: currentLanguage.targetLanguageCode, baseLanguageCode: currentLanguage.baseLanguageCode } : pair ?? { targetLanguageCode: '', baseLanguageCode: '' }
    message.value = ''
    state.value = 'preview'
    return true
  } catch (error) {
    message.value = error instanceof Error ? error.message : 'Could not read the file.'
    state.value = 'error'
    return false
  }
}

async function choose(event: Event) {
  const selected = (event.target as HTMLInputElement).files?.[0]
  if (!selected) return
  batchTags.value = ''
  cancelCheck()
  bytes.value = null
  file.value = null
  state.value = 'reading'
  try {
    bytes.value = new Uint8Array(await selected.arrayBuffer())
    await read()
  } catch (error) {
    reportError('Read note file', error)
    message.value = 'Could not read the file. Choose another file.'
    state.value = 'error'
  }
}

async function save() {
  if (invalidName.value || (creatingDeck.value && !cardTypes.value.length) || checking.value || !props.services || !plan.value || !validPair(language.value) || plan.value.problems.length || !plan.value.notes.length || state.value !== 'preview') return
  const current = plan.value
  const links = preview.value
  const selectedLanguage = language.value
  const selectedCardTypes = creatingDeck.value ? [...cardTypes.value] : undefined
  message.value = ''
  state.value = 'saving'
  try {
    const tags = batchTags.value.split(/[,\n]/).map(tag => tag.trim()).filter(Boolean)
    const inputs = current.notes.map(row => ({
      ...selectedLanguage,
      targetText: row.targetText, grammar: row.grammar, meaning: row.meaning, context: row.context ?? '', source: row.source ?? '',
      tags: [...new Set([...row.tags, ...tags])], check: links?.checks.get(row.outputId ?? row.number), ...(selectedCardTypes && { cardTypes: selectedCardTypes }),
    }))
    const deck = selectedDeck.value
    const importDestination = !destination.value
      ? { kind: 'new' as const, name: newName.value, cardTypes: selectedCardTypes! }
      : deck ? { kind: 'existing' as const, deck } : undefined
    await addNotes(inputs, props.services, importDestination, false, !importDestination ? selectedCardTypes : undefined)
    result.value = { linked: links?.linked, added: current.notes.length, duplicates: current.duplicates, problems: current.problems.length }
    state.value = 'saved'
    cancelCheck()
    await nextTick()
    resultPanel.value?.focus()
  } catch (error) {
    message.value = ''
    if (error instanceof StaleDeckError) {
      if (await read(file.value?.delimiter)) message.value = 'Deck unavailable. Check the deck and name.'
      return
    }
    if (error instanceof DeckConflict) {
      if (await read(file.value?.delimiter)) message.value = 'Deck languages were chosen in another window. Check the updated preview.'
      return
    }
    reportError('Import notes', error)
    message.value = 'Could not import notes. Your preview is still here; try again.'
    state.value = 'preview'
    await nextTick()
    confirmButton.value?.focus()
  }
}

function describeGrammar(row: ImportRow) {
  return Object.entries(row.grammar ?? {}).map(([key, value]) => value === 'yes' ? key : value).join(' · ')
}

function reset() {
  if (!destination.value) destination.value = DEFAULT_DECK_ID
  newName.value = ''
  cardTypes.value = ['recognition', 'production']
  batchTags.value = ''
  cancelCheck()
  bytes.value = null
  file.value = null
  message.value = ''
  state.value = 'idle'
}
</script>

<template>
  <p class="muted">
    Choose a UTF-8 or Unicode text file with target (target text) and base (meaning) columns,
    or use two language codes or names such as fr,de or French,German.
    App note files are also supported. Files stay on this device.
  </p>
  <div
    v-if="bytes && state !== 'saved'"
    class="form-panel"
  >
    <label>Deck
      <select
        v-model="destination"
        aria-label="Deck"
        :disabled="state === 'reading' || state === 'saving'"
        @change="read(file?.delimiter)"
      >
        <option :value="DEFAULT_DECK_ID">Default</option>
        <option
          v-for="deck in decks.filter(item => item.id !== DEFAULT_DECK_ID)"
          :key="deck.id"
          :value="deck.id"
        >
          {{ deck.name }}
        </option>
        <option value="">New deck</option>
      </select>
    </label>
    <label v-if="!destination">Deck name
      <input
        ref="nameInput"
        v-model="newName"
        required
        :disabled="state === 'saving'"
        :aria-invalid="invalidName"
        aria-describedby="deck-name-help"
      >
      <span id="deck-name-help">{{ newName.trim() && invalidName ? 'Choose a different deck name.' : 'Use a unique name other than Default.' }}</span>
    </label>
  </div>
  <div aria-live="polite">
    <p v-if="state === 'reading'">
      Reading file…
    </p>
    <p v-if="state === 'saving'">
      Importing notes…
    </p>
    <p v-if="message">
      {{ message }}
    </p>
    <div
      v-if="state === 'saved'"
      ref="resultPanel"
      tabindex="-1"
      class="panel"
    >
      <p v-if="result.linked !== undefined">
        {{ result.added }} notes added, {{ result.linked }} linked.
        Skipped {{ result.duplicates }} duplicate notes.
      </p>
      <p v-else>
        Added {{ result.added }} notes; skipped {{ result.duplicates }} duplicate notes.
      </p>
      <p><RouterLink :to="{ name: 'library' }">View notes</RouterLink></p>
      <button
        type="button"
        @click="reset"
      >
        Import another file
      </button>
    </div>
    <div
      v-if="state === 'preview' && file && plan"
      class="panel form-panel"
    >
      <p>Layout: {{ file.layout }}. Ignored columns: {{ file.ignoredColumns.join(', ') || 'none' }}.</p>
      <label>Delimiter
        <select
          ref="delimiterSelect"
          :value="file.delimiter"
          @change="read(($event.target as HTMLSelectElement).value as Delimiter)"
        >
          <option value=",">Comma</option><option value="&#9;">Tab</option><option value=";">Semicolon</option>
        </select>
      </label>
      <template v-if="deckLanguage || file.headerPair">
        <p>Target language: {{ languageName(language.targetLanguageCode) }} · Base language: {{ languageName(language.baseLanguageCode) }}</p>
        <button
          v-if="!deckLanguage"
          type="button"
          @click="language = swapLanguages(language)"
        >
          Swap languages
        </button>
      </template>
      <template v-else>
        <LanguageChoices
          v-model="language"
          :languages="languages"
        />
        <p
          v-if="language.targetLanguageCode && language.targetLanguageCode === language.baseLanguageCode"
          role="alert"
        >
          Choose two different languages.
        </p>
      </template>
      <fieldset v-if="creatingDeck">
        <legend>Card types for new notes</legend>
        <label class="check-choice"><input
          v-model="cardTypes"
          type="checkbox"
          value="recognition"
        > Recognition</label>
        <label class="check-choice"><input
          v-model="cardTypes"
          type="checkbox"
          value="production"
        > Production</label>
        <p
          v-if="!cardTypes.length"
          role="alert"
        >
          Choose at least one card type.
        </p>
      </fieldset>
      <label
        v-if="reversedGrammar"
        class="link-option"
      >
        <input
          v-model="ignoreGrammar"
          type="checkbox"
        >
        Ignore grammar column
      </label>
      <label>Tags for all imported notes
        <textarea
          v-model="batchTags"
          name="import-tags"
          rows="2"
          placeholder="Separate tags with commas or Enter"
        />
      </label>
      <p>{{ file.rows.length }} source rows. {{ plan.notes.length }} notes to add. {{ plan.duplicates }} duplicate notes.</p>
      <details v-if="plan.changes.length">
        <summary>Review interpretations ({{ plan.changes.length }})</summary>
        <ul>
          <li
            v-for="change in plan.changes"
            :key="change"
          >
            {{ change }}
          </li>
        </ul>
      </details>
      <details v-if="plan.removals.length">
        <summary>{{ plan.duplicates }} duplicate notes removed</summary>
        <ul>
          <li
            v-for="({ removed, kept, reason }, index) in plan.removals"
            :key="index"
          >
            {{ removed.targetText }} — {{ removed.meaning }}. Removed row {{ removed.number }} {{ describeGrammar(removed) }} {{ removed.source }}.
            <template v-if="kept">
              Kept row {{ kept.number }} {{ kept.source }} {{ describeGrammar(kept) }} {{ kept.context }} {{ kept.tags.join(', ') }}
            </template>
            {{ reason }}
          </li>
        </ul>
      </details>
      <p
        v-if="plan.problems.length"
        role="alert"
      >
        Import blocked. Correct the file and try again. {{ plan.problems.length }} problem {{ plan.problems.length === 1 ? 'row' : 'rows' }}.
      </p>
      <ul v-if="plan.problems.length">
        <li
          v-for="problem in plan.problems"
          :key="problem.number"
        >
          Row {{ problem.number }}: {{ problem.reason }}
        </li>
      </ul>
      <p v-if="!plan.notes.length && !file.rows.length">
        The file has no note rows.
      </p>
      <p v-else-if="!plan.notes.length && plan.problems.length">
        No notes can be added; check the problem rows above.
      </p>
      <p v-else-if="!plan.notes.length">
        All notes are duplicates.
      </p>
      <template v-if="(preview || (plan.notes.length && !plan.problems.length)) && services?.lexicon && validPair(language) && cleaningRules(language.targetLanguageCode)">
        <label class="link-option">
          <input
            ref="checkbox"
            type="checkbox"
            :disabled="!online"
            :checked="checking || !!preview"
            @change="toggleLinks"
          >
          Link words that have exactly one compatible match in the {{ languageName(language.targetLanguageCode) }} lexicon
        </label>
        <p v-if="!online">
          Linking needs a connection. You can link words later from the Library.
        </p>
        <p v-else-if="checking">
          Checking {{ plan.notes.length }} {{ plan.notes.length === 1 ? 'note' : 'notes' }}…
        </p>
        <p v-else-if="failed">
          Could not check words. Import without linking, or try again.
        </p>
        <p v-else-if="preview">
          {{ preview.linked }} will be linked. {{ preview.several }} {{ preview.several === 1 ? 'has' : 'have' }} several matches and {{ preview.none }} {{ preview.none === 1 ? 'has' : 'have' }} none.
          <span v-if="preview.confirmation">{{ preview.confirmation }} {{ preview.confirmation === 1 ? 'needs' : 'need' }} confirmation. </span>
          <span v-if="preview.skipped">{{ preview.skipped }} {{ preview.skipped === 1 ? 'was skipped because it is not a single word' : 'were skipped because they are not single words' }}. </span>
          You can link words later from the Library.
        </p>
      </template>
      <button
        v-if="plan.notes.length || (reversedGrammar && plan.problems.length)"
        ref="confirmButton"
        type="button"
        class="button-primary"
        :disabled="plan.problems.length > 0 || invalidName || (creatingDeck && !cardTypes.length) || checking || !validPair(language)"
        @click="save"
      >
        Import {{ plan.notes.length }} notes
      </button>
      <button
        type="button"
        @click="reset"
      >
        Choose another file
      </button>
    </div>
  </div>
  <label
    v-if="state === 'idle' || state === 'error'"
    class="file-picker"
  >Note file
    <input
      ref="picker"
      type="file"
      accept=".csv,.tsv,.txt"
      @change="choose"
    >
  </label>
  <button
    v-if="state === 'error' && bytes"
    type="button"
    @click="read()"
  >
    Try again
  </button>
</template>

<style scoped>
details { min-width: 0; overflow-wrap: anywhere; }
.form-panel .link-option {
  grid-template-columns: auto 1fr;
  align-items: start;
  gap: var(--space-2);
}
.link-option input { width: 1.25rem; height: 1.25rem; min-height: 0; margin: 0; }
</style>
