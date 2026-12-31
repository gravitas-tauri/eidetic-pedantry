<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import { languagePack } from '../core/grammar'
import { classes, defaultPractice, objectives, type Objective, type Practice } from '../core/selection/practice'
import StudyDeckList from './StudyDeckList.vue'
import CardFace from './CardFace.vue'
import { presentQuestion } from '../core/selection/presentation'
import { loadPractice, previewPractice } from '../modules/study'
import { reportError } from '../shared/reportError'
import TogglePills from '../shared/ui/TogglePills.vue'
import { servicesKey } from './providers'

defineProps<{ disabled: boolean, configuring: boolean }>()
const practice = defineModel<Practice>({ required: true })
const emit = defineEmits<{ ready: [value: boolean], change: [] }>()
const services = inject(servicesKey)!
const data = shallowRef<Awaited<ReturnType<typeof loadPractice>>>()
const failed = ref(false)
const retry = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const dialog = ref<HTMLDialogElement>()
const result = computed(() => data.value && services.value &&
  previewPractice(data.value, practice.value, services.value.clock.now()))

let generation = 0
async function load() {
  const request = ++generation
  const retrying = failed.value
  failed.value = false
  emit('ready', false)
  try {
    if (!services.value) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    const updated = await loadPractice(services.value)
    if (request !== generation) return
    data.value = updated
    emit('ready', true)
  } catch (cause) {
    if (request !== generation) return
    reportError('Load session choices', cause)
    failed.value = true
  }
  if (retrying) {
    await nextTick()
    if (failed.value) retry.value?.focus()
    else panel.value?.focus()
  }
}
onMounted(load)
watch(() => services.value?.linking?.background.busy, busy => {
  if (busy === false) void load()
})
watch(practice, () => emit('change'), { deep: true })

const labels = { noun: 'Nouns', verb: 'Verbs', adj: 'Adjectives' }
const noteTypes: Objective[] = ['recognition', 'production']
const chosen = (key: Objective) => practice.value.objectives.includes(key)
function toggle(key: Objective) {
  const list = practice.value.objectives
  if (chosen(key)) list.splice(list.indexOf(key), 1)
  else list.push(key)
}

const decks = computed(() => new Map(data.value?.library.decks.map(deck => [deck.id, deck])))
const refinementsByLanguage = computed(() => {
  const choices = { cases: {}, strengths: {}, tenses: {} }
  const languages = new Set(result.value?.material.map(note => decks.value.get(note.deckId)?.targetLanguageCode))
  for (const language of languages) {
    const pack = language && languagePack(language)
    if (!pack) continue
    Object.assign(choices.cases, pack.practice.cases)
    Object.assign(choices.strengths, pack.practice.strengths)
    Object.assign(choices.tenses, pack.practice.tenses)
  }
  return choices
})
const hasCases = computed(() => Object.keys(refinementsByLanguage.value.cases).length > 0)
const reviewCount = computed(() => [...result.value?.decisions.values() ?? []].filter(item => item.review).length)
const linked = computed(() => result.value?.material.filter(note => result.value?.parts.has(note.id)) ?? [])
const groups = computed(() => {
  const groups = [{ label: 'Note form', count: 0, keys: noteTypes }]
  for (const pos of Object.keys(classes) as (keyof typeof classes)[]) {
    const count = linked.value.filter(note => result.value?.parts.get(note.id) === pos).length
    const keys = classes[pos].filter(key => key !== 'declension' || hasCases.value || chosen(key))
    if (count || keys.some(chosen)) groups.push({ label: labels[pos], count, keys })
  }
  return groups
})
const scope = computed(() => result.value?.selected.map(pos => labels[pos].toLowerCase()) ?? [])
const join = (items: string[]) => items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1]
function count(n: number, noun: string) {
  return n + ' ' + noun + (n === 1 ? '' : 's')
}
const summary = computed(() => {
  const selection = result.value
  if (!selection || !practice.value.objectives.length) return 'Choose what to practise'
  const n = selection.notes.length
  if (!n) return selection.material.length ? 'No matching linked words' : 'No matching notes'
  const parts = [...new Set(selection.notes.map(note => selection.parts.get(note.id)))]
  const names = parts.flatMap(pos => pos ? [n === 1 ? pos === 'adj' ? 'adjective' : pos : labels[pos].toLowerCase()] : [])
  const title = scope.value.length ? n + ' linked ' + join(names) : count(n, 'note')
  const total = selection.cards.length + selection.missing.length
  return title + ' · ' + count(total, 'question')
})

const titles = { wordTypes: 'Word types', decks: 'Source decks', tags: 'Note tags', cases: 'Case', adjectiveCases: 'Adjective case', strengths: 'Strength', tenses: 'Tense' }
type Picker = keyof typeof titles
const material: Picker[] = ['decks', 'tags', 'wordTypes']
const options = computed<Record<Picker, Record<string, string>>>(() => ({
  decks: Object.fromEntries([...decks.value].map(([id, deck]) => [id, deck.name])),
  tags: Object.fromEntries([...new Set(data.value?.library.notes.flatMap(note => note.tags))].sort().map(tag => [tag, tag])),
  ...refinementsByLanguage.value,
  wordTypes: labels,
  cases: Object.fromEntries(Object.entries(refinementsByLanguage.value.cases).filter(([key]) => key !== 'nom')) as Record<string, string>,
  adjectiveCases: refinementsByLanguage.value.cases,
}))
function refinements(group: string): Picker[] {
  if (group === labels.noun && chosen('declension') && hasCases.value) return ['cases']
  if (group === labels.verb && chosen('conjugation')) return ['tenses']
  if (group === labels.adj && chosen('agreement') && hasCases.value) return ['adjectiveCases', 'strengths']
  return []
}
function display(key: Picker) {
  return (practice.value[key] ?? []).map(id => options.value[key][id] ?? id).join(', ') || (key === 'tags' ? 'Any' : 'All')
}
const picker = ref<Picker>()
const previewing = ref(false)
const draft = ref<string[]>([])
async function open(key?: Picker) {
  previewing.value = !key
  picker.value = key
  draft.value = key ? [...practice.value[key] ?? []] : []
  if (key === 'cases') draft.value = draft.value.filter(id => id !== 'nom')
  await nextTick()
  dialog.value?.showModal()
}
function apply() {
  const key = picker.value
  if (key) {
    if (key === 'wordTypes') {
      const types = (Object.keys(classes) as (keyof typeof classes)[]).filter(type => draft.value.includes(type))
      if (types.length) practice.value.wordTypes = types
      else delete practice.value.wordTypes
    } else practice.value[key] = draft.value
    if (key === 'decks' || key === 'tags') {
      practice.value.tenses = practice.value.tenses.filter(id => id in options.value.tenses)
      if (!hasCases.value) {
        practice.value.adjectiveCases = []
        practice.value.strengths = []
      }
    }
  }
  dialog.value?.close()
}
const preview = computed(() => {
  const selection = result.value
  if (!selection || picker.value) return []
  const notes = new Map(selection.notes.map(note => [note.id, note]))
  const rows = new Map<string, NonNullable<ReturnType<typeof presentQuestion>>[]>()
  const addPrompt = (card: Parameters<typeof presentQuestion>[0]) => {
    const note = notes.get(card.noteId)!
    const question = presentQuestion(card, note, decks.value.get(note.deckId), selection.words.get(note.id))
    if (!question) return
    const list = rows.get(note.id) ?? []
    list.push(question)
    rows.set(note.id, list)
  }
  for (const card of selection.cards) addPrompt(card)
  for (const card of selection.missing) addPrompt(card)
  return selection.notes.map(note => ({ note, prompts: rows.get(note.id) ?? [] }))
})
function describe() {
  const p = practice.value
  const parts = [p.decks.length ? [...p.decks].sort().map(id => options.value.decks[id] ?? id).join(', ') : 'All decks']
  if (p.review) return parts.join('') + ' · Deck review'
  if (p.wordTypes?.length) parts.push(display('wordTypes'))
  if (p.tags.length) parts.push([...p.tags].sort().map(tag => '#' + tag).join(' '))
  for (const [key, label] of Object.entries(objectives)) {
    if (!p.objectives.includes(key as Objective)) continue
    const fields: Picker[] = key === 'declension' ? ['cases'] : key === 'conjugation' ? ['tenses'] : key === 'agreement' ? ['adjectiveCases', 'strengths'] : []
    const details = fields.flatMap(field => [...p[field] ?? []].sort().map(id => options.value[field][id] ?? id))
    parts.push([label, ...details].join(' '))
  }
  return parts.join(' · ')
}
defineExpose({ summary, describe, reload: load, preview: () => open() })
</script>

<template>
  <div
    v-if="failed"
    role="alert"
  >
    Could not load session filters.
    <button
      ref="retry"
      type="button"
      @click="load"
    >
      Retry filters
    </button>
  </div>
  <p
    v-else-if="!result"
    role="status"
  >
    Loading session choices…
  </p>
  <div
    v-else
    ref="panel"
    tabindex="-1"
    class="practice"
  >
    <template v-if="configuring">
      <div class="line">
        <h2>Study material</h2>
        <button
          type="button"
          class="link"
          :disabled="disabled"
          @click="practice = { ...defaultPractice(), review: practice.review }"
        >
          Reset
        </button>
      </div>
      <section class="box">
        <button
          v-for="key in material.filter(item => !practice.review || item === 'decks')"
          :key="key"
          class="pick"
          type="button"
          :disabled="disabled"
          aria-haspopup="dialog"
          @click="open(key)"
        >
          {{ titles[key] }} <span>{{ display(key) }}</span>
        </button>
        <p>{{ count(result.material.length, 'note') }} · {{ linked.length }} linked</p>
        <p v-if="reviewCount">
          Grammar to review · {{ reviewCount }}
        </p>
      </section>
      <template v-if="!practice.review">
        <h2>What to practise</h2>
        <section class="box">
          <div
            v-for="group in groups"
            :key="group.label"
            class="group"
          >
            <div class="line">
              <b>{{ group.label }}</b>
              <small>{{ group.label === 'Note form' ? (scope.length ? 'Linked ' + join(scope) : 'All notes') : group.count + ' linked' }}</small>
            </div>
            <TogglePills
              class="chips"
              :label="group.label"
              :items="group.keys.map(key => ({ value: key, label: objectives[key] }))"
              :selected="group.keys.filter(chosen)"
              :disabled="disabled"
              @toggle="toggle"
            />
            <button
              v-for="key in refinements(group.label)"
              :key="key"
              type="button"
              class="pick"
              aria-haspopup="dialog"
              :disabled="disabled"
              @click="open(key)"
            >
              {{ titles[key] }} <span>{{ display(key) }}</span>
            </button>
          </div>
        </section>
        <p
          v-if="result.material.length > linked.length"
          class="hint"
        >
          {{ count(result.material.length - linked.length, 'unlinked note') }} · {{ scope.length ? 'excluded from this session' : 'note practice only' }}
        </p>
      </template>
    </template>
    <slot />
    <dialog
      ref="dialog"
      aria-labelledby="practice-title"
      @close="previewing = false"
    >
      <h2 id="practice-title">
        {{ picker ? titles[picker] : 'Session preview' }}
      </h2>
      <template v-if="picker">
        <p>{{ picker === 'tags' ? 'Require every selected tag.' : 'Leave empty to include all.' }}</p>
        <p v-if="picker === 'cases' && practice.cases.includes('nom')">
          Nominative is unavailable. Applying these choices removes it from this selection.
        </p>
        <StudyDeckList
          v-if="picker === 'decks'"
          v-model="draft"
          :names="options.decks"
          :selected="practice.decks"
        />
        <template v-else>
          <label
            v-for="id in new Set([...Object.keys(options[picker]), ...(picker === 'cases' ? [] : practice[picker] ?? [])])"
            :key="id"
          >
            {{ options[picker][id] ?? id }}
            <input
              v-model="draft"
              type="checkbox"
              :value="id"
            >
          </label>
        </template>
        <p v-if="!Object.keys(options[picker]).length">
          No choices available.
        </p>
      </template>
      <template v-else-if="previewing">
        <p>{{ summary }}</p>
        <article
          v-for="row in preview"
          :key="row.note.id"
        >
          <CardFace
            v-for="(prompt, i) in row.prompts"
            :key="i"
            :question="prompt"
            preview
          />
          <p v-if="!row.prompts.length">
            <b :lang="decks.get(row.note.deckId)?.targetLanguageCode">{{ row.note.targetText }}</b>
            No eligible questions
          </p>
        </article>
      </template>
      <div class="line">
        <button
          v-if="picker"
          type="button"
          @click="dialog?.close()"
        >
          Cancel
        </button>
        <button
          type="button"
          class="button-primary"
          @click="apply"
        >
          Done
        </button>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.practice { display:grid; gap: var(--space-2); min-width:0; }
.line, .pick, label { display:flex; gap:8px; align-items:center; justify-content:space-between; }
.link,.pick { border:0; padding:0; background:none; }
.link { text-decoration:underline; text-underline-offset:3px; }
.pick { min-height:44px; overflow-wrap:anywhere; width:100%; font-weight:400; text-align:left; }
.pick span { margin-left:auto; text-align:right; font-weight:600; }
.pick::after { content:'⌄'; }
.box,dialog { background:var(--color-surface); border:1px solid var(--color-line); border-radius:var(--radius-lg); padding:0 14px; color:inherit; }
.box > *, .practice > * { margin:0; }
.group { padding-block:8px; }
.group + .group, .pick + .pick, article + article { border-top:1px solid var(--color-line); }
.chips { margin-top:6px; }
small,p,.line { font-size:var(--text-sm); }
small,p { color:var(--color-ink-muted); }
.box > p { padding-block:6px; }
.hint { padding:10px; border-radius:12px; background:var(--color-surface-muted); }
dialog { width:min(94vw,480px); max-height:80dvh; padding:18px; overflow:auto; overflow-wrap:anywhere; }
dialog::backdrop { background:#10261f70; }
dialog label,article { min-height:44px; padding-block:8px; }
dialog input { flex:none; width:22px; height:22px; min-height:0; }
dialog .line { margin-top:12px; }
</style>
