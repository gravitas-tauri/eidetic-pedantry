<script lang="ts">
import { languagePack, type NoteGrammar } from '../core/grammar'
import { canonical } from '../core/log'
import type { Note } from '../core/model'
import type { NoteConflict } from '../core/sync'

/** One note as the person is combining it. */
export interface NoteDraft {
  targetText: string
  meaning: string
  context: string
  source: string
  tagText: string
  deckId: string
  grammar?: NoteGrammar
}

/** What to do with a note that was also deleted. */
export type DeletedNoteChoice = 'keep' | 'delete'

export type NoteProblem = { readonly field: 'choice' | 'targetText' | 'meaning'; readonly text: string }

/** A version in a deleted deck moves to one that another version uses. */
export function draftOf({ targetText, meaning, context = '', source = '', tags, deckId, grammar }: Note, { decks }: NoteConflict): NoteDraft {
  return {
    targetText, meaning, context, source, tagText: tags.join('\n'),
    deckId: decks.some(deck => deck.id === deckId) ? deckId : decks[0]!.id, ...(grammar && { grammar }),
  }
}

export function sameDraft(a: NoteDraft, b: NoteDraft): boolean {
  return canonical({ ...a, grammar: a.grammar ?? null }) === canonical({ ...b, grammar: b.grammar ?? null })
}

function describeGrammar(grammar: NoteGrammar | undefined, language: string): string {
  const described = (languagePack(language)?.fields ?? []).flatMap(({ key, label, choices }) => {
    const value = grammar?.[key]
    return value === undefined ? [] : [`${label}: ${choices[value] ?? value}`]
  })
  if (grammar?.literal) described.push('Text kept exactly as written')
  return described.join(', ') || 'None'
}
</script>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { languageName } from '../core/model'
import type { NoteVersion } from '../core/sync'
import { NoteDetails } from '../modules/note-edit'
import { formatTime } from './syncMessages'

/** The competing versions of one note, and the one to keep. */
const props = defineProps<{ conflict: NoteConflict; problem?: NoteProblem }>()
const draft = defineModel<NoteDraft>({ required: true })
/** Applies only if the note was also deleted. */
const choice = defineModel<DeletedNoteChoice>('choice')
const keeps = computed(() => !props.conflict.deletion || choice.value === 'keep')
const id = useId()
const languages = computed(() => props.conflict.decks[0]!)
const where = ({ sources }: Pick<NoteVersion, 'sources'>) => sources.includes(0) ? 'On this device' : 'From another device'
const grammarKey = (grammar?: NoteGrammar) => canonical(grammar ?? null)

const grammars = computed(() => [...new Map(props.conflict.versions.map(({ note: { grammar } }) =>
  [grammarKey(grammar), { grammar, label: describeGrammar(grammar, languages.value.targetLanguageCode) }]))])
const chosenGrammar = computed({
  get: () => grammarKey(draft.value.grammar),
  set(key) { draft.value.grammar = grammars.value.find(([other]) => other === key)?.[1].grammar },
})

/** Wording and meaning identify a version. Show anything else only if it differs. */
const details = computed(() => {
  const { versions, decks } = props.conflict
  const { targetLanguageCode, baseLanguageCode } = languages.value
  const rows: { label: string; lang?: string; always?: boolean; text: (note: Note) => string }[] = [
    { label: 'Target text', lang: targetLanguageCode, always: true, text: note => note.targetText },
    { label: 'Meaning', lang: baseLanguageCode, always: true, text: note => note.meaning },
    { label: 'Deck', text: note => decks.find(deck => deck.id === note.deckId)?.name ?? 'Deleted deck' },
    { label: 'Grammar', text: note => describeGrammar(note.grammar, targetLanguageCode) },
    { label: 'Context', text: note => note.context || 'None' },
    { label: 'Source', text: note => note.source || 'None' },
    { label: 'Note tags', text: note => note.tags.join(', ') || 'None' },
  ]
  return rows.filter(({ always, text }) => always || new Set(versions.map(({ note }) => text(note))).size > 1)
})

function use({ note }: NoteVersion) {
  const typed = !props.conflict.versions.some(version => sameDraft(draftOf(version.note, props.conflict), draft.value))
  if (typed && !window.confirm('Replace your edits with this version?')) return
  draft.value = draftOf(note, props.conflict)
  choice.value = 'keep'
}
</script>

<template>
  <h3>Note “{{ conflict.versions[0]!.note.targetText }}”</h3>
  <div
    v-for="(version, index) in conflict.versions"
    :key="index"
    class="notice-info version"
  >
    <p :id="`${id}-${index}`">
      <strong>{{ where(version) }}</strong> · Changed {{ formatTime(version.changedAt) }}
    </p>
    <dl>
      <template
        v-for="{ label, lang, text } in details"
        :key="label"
      >
        <dt>{{ label }}</dt>
        <dd :lang="lang">
          {{ text(version.note) }}
        </dd>
      </template>
    </dl>
    <button
      type="button"
      class="button-small"
      :aria-pressed="keeps && sameDraft(draftOf(version.note, conflict), draft)"
      :aria-describedby="`${id}-${index}`"
      @click="use(version)"
    >
      Use this version
    </button>
  </div>
  <template v-if="conflict.deletion">
    <p class="notice-info">
      <strong>{{ where(conflict.deletion) }}</strong> · Deleted {{ formatTime(conflict.deletion.changedAt) }}
    </p>
    <fieldset
      class="deleted"
      :data-missing="problem?.field === 'choice' || undefined"
      :aria-describedby="problem?.field === 'choice' ? `${id}-problem` : undefined"
    >
      <legend>Keep this note?</legend>
      <label class="check-choice">
        <input
          v-model="choice"
          type="radio"
          :name="`${id}-choice`"
          value="keep"
        >
        <span>Keep it, with its cards and review history</span>
      </label>
      <label class="check-choice">
        <input
          v-model="choice"
          type="radio"
          :name="`${id}-choice`"
          value="delete"
        >
        <span>Delete it on all devices</span>
      </label>
      <p
        v-if="problem?.field === 'choice'"
        :id="`${id}-problem`"
        role="alert"
        class="field-error"
      >
        {{ problem.text }}
      </p>
    </fieldset>
  </template>
  <template v-if="keeps">
    <h3>Version to keep</h3>
    <label>Target text ({{ languageName(languages.targetLanguageCode) }})
      <textarea
        v-model="draft.targetText"
        :lang="languages.targetLanguageCode"
        required
        :aria-invalid="problem?.field === 'targetText' || undefined"
        :aria-describedby="problem?.field === 'targetText' ? `${id}-problem` : undefined"
      />
    </label>
    <label>Meaning ({{ languageName(languages.baseLanguageCode) }})
      <textarea
        v-model="draft.meaning"
        :lang="languages.baseLanguageCode"
        required
        :aria-invalid="problem?.field === 'meaning' || undefined"
        :aria-describedby="problem?.field === 'meaning' ? `${id}-problem` : undefined"
      />
    </label>
    <p
      v-if="problem && problem.field !== 'choice'"
      :id="`${id}-problem`"
      role="alert"
      class="field-error"
    >
      {{ problem.text }}
    </p>
    <label v-if="details.some(({ label }) => label === 'Deck')">Deck
      <select v-model="draft.deckId">
        <option
          v-for="deck in conflict.decks"
          :key="deck.id"
          :value="deck.id"
        >{{ deck.name }}</option>
      </select>
    </label>
    <label v-if="grammars.length > 1">Grammar
      <select v-model="chosenGrammar">
        <option
          v-for="[key, { label }] in grammars"
          :key="key"
          :value="key"
        >{{ label }}</option>
      </select>
    </label>
    <NoteDetails
      v-model:context="draft.context"
      v-model:source="draft.source"
      v-model:tags="draft.tagText"
    />
  </template>
</template>

<style scoped>
.deleted { min-width: 0; margin: 0; padding: 0; border: 0; }
.version { display: grid; gap: var(--space-2); }
.version dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-1) var(--space-3); margin: 0; }
.version dt { color: var(--color-ink-muted); }
.version dd { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.version button { justify-self: start; }
.version button[aria-pressed='true'] { border-color: var(--color-brand); box-shadow: inset 0 0 0 1px var(--color-brand); }
</style>
