<script setup lang="ts">
import { computed } from 'vue'
import { formKey, type InflectedFormResult } from '../../core/grammar'
import type { Lexeme } from '../../core/lexicon'

const props = defineProps<{ language: string, word: Lexeme, results: InflectedFormResult[], selectable?: ReadonlySet<string> }>()
const selected = defineModel<string[]>({ default: () => [] })
type Cell = { text: string, key?: string, prompt?: string, missing?: boolean, starting?: boolean }[]
type Table = { caption: string, columns: string[], rows: { label: string, cells: Cell[] }[] }
const cases = [['nom', 'Nominativ'], ['acc', 'Akkusativ'], ['dat', 'Dativ'], ['gen', 'Genitiv']]
const persons = ['1.sg', '2.sg', '3.sg', '1.pl', '2.pl', '3.pl']

const byKey = computed(() => new Map(props.results.map(form => [formKey(form), form])))

function value(kind: InflectedFormResult['kind'], features: string, subject = false): Cell {
  const form = byKey.value.get(formKey({ kind, features }))
  if (!form) return [{ text: 'Not offered', missing: true }]
  if (form.status !== 'available') return [{ text: form.status === 'unavailable' ? form.reason : 'Not supported', missing: true }]
  return [{ key: formKey(form), prompt: form.prompt, text: form.answers.map(answer => subject && form.subject
    ? form.subject + (form.subject.endsWith('’') ? '' : ' ') + answer : answer).join(', ') }]
}

function columnKeys(table: Table, index: number) {
  return table.rows.flatMap(row => row.cells[index]!.flatMap(part =>
    part.key && props.selectable?.has(part.key) ? [part.key] : []))
}

function toggleColumn(keys: string[]) {
  const values = new Set(selected.value)
  const clear = keys.every(key => values.has(key))
  for (const key of keys) {
    if (clear) values.delete(key)
    else values.add(key)
  }
  selected.value = [...values]
}

const tables = computed<Table[]>(() => {
  const { word, language } = props
  if (language === 'de' && word.pos === 'noun') {
    const numbers = word.tags.includes('plural-only') ? ['pl'] : ['sg', 'pl']
    return [{ caption: `Inflected forms of ${word.lemma}`, columns: numbers.map(n => n === 'sg' ? 'Singular' : 'Plural'),
      rows: cases.map(([key, label]) => ({ label: label!, cells: numbers.map(number => {
        const article = value('article', `def.${key}.${number}`)
        const starting = key === 'nom' && (number === 'sg' || word.tags.includes('plural-only'))
        const noun = starting ? [{ text: word.lemma, starting: true }]
          : value(key === 'nom' && number === 'pl' ? 'plural' : 'declension', key === 'nom' && number === 'pl' ? 'pl' : `${key}.${number}`)
        return [...article, ...noun]
      }) })) }]
  }
  if (language === 'de' && word.pos === 'adj') {
    const columns = [['m.sg', 'Masculine'], ['f.sg', 'Feminine'], ['n.sg', 'Neuter'], ['pl', 'Plural']]
    return [['strong', 'Strong'], ['weak', 'Weak'], ['mixed', 'Mixed']].map(([pattern, title]) => ({
      caption: `${title} agreement of ${word.lemma}`, columns: columns.map(column => column[1]!),
      rows: cases.map(([key, label]) => ({ label: label!, cells: columns.map(([column]) => value('agreement', `${pattern}.${key}.${column}`)) })),
    }))
  }
  if (language === 'fr' && word.pos === 'adj') {
    return [{ caption: `Inflected forms of ${word.lemma}`, columns: ['Singular', 'Plural'], rows: [
      { label: 'Masculine', cells: [[{ text: 'Not offered', missing: true }], value('agreement', 'm.pl')] },
      { label: 'Feminine', cells: [value('agreement', 'f.sg'), value('agreement', 'f.pl')] },
    ] }]
  }
  if (word.pos === 'verb') {
    const groups: [string, string, [string, string][]][] = language === 'de' ? [['', 'Inflected forms', [['pres', 'Präsens'], ['pret', 'Präteritum'], ['perf', 'Perfekt'], ['plup', 'Plusquamperfekt'], ['fut1', 'Futur I']]]]
      : [['', 'Inflected forms', [['pres', 'Présent'], ['pc', 'Passé composé']]],
        ['reflexive.', 'Reflexive forms', [['pres', 'Présent']]]]
    const labels = language === 'de' ? ['ich', 'du', 'er / es', 'wir', 'ihr', 'sie'] : ['je', 'tu', 'il', 'nous', 'vous', 'ils']
    return groups.flatMap(([prefix, title, tenses]) => {
      const availableTenses = tenses.filter(([tense]) => props.results.some(form => form.features.startsWith(`${prefix}ind.${tense}.`)))
      if (!availableTenses.length) return []
      return [{ caption: `${title} of ${word.lemma}`, columns: availableTenses.map(([, label]) => label),
        rows: persons.map((person, i) => ({ label: labels[i]!, cells: availableTenses.map(([tense]) => value('conjugation', `${prefix}ind.${tense}.${person}`, language !== 'de')) })) }]
    })
  }
  const labels: Record<string, string> = { 'def.sg': 'Article · singular', pl: 'plural', 'f.sg': 'Feminine singular', 'm.pl': 'Masculine plural', 'f.pl': 'Feminine plural' }
  return [{ caption: `Inflected forms of ${word.lemma}`, columns: ['Forms'], rows: props.results.map(form => ({
    label: labels[form.features] ?? form.features, cells: [value(form.kind, form.features)],
  })) }]
})
const layouts = computed(() => tables.value.map(table => ({
  ...table,
  headers: table.columns.map((label, index) => {
    const keys = props.selectable && props.word.pos === 'verb' ? columnKeys(table, index) : []
    const count = keys.filter(key => selected.value.includes(key)).length
    return { label, keys, count }
  }),
})))
</script>

<template>
  <div
    v-for="table in layouts"
    :key="table.caption"
    class="table-scroll"
  >
    <table>
      <caption>{{ table.caption }}</caption>
      <thead>
        <tr>
          <th scope="col">
            {{ word.pos === 'verb' ? 'Person' : language === 'de' ? 'Case' : 'Selection' }}
          </th>
          <th
            v-for="column in table.headers"
            :key="column.label"
            scope="col"
          >
            <label
              v-if="column.keys.length"
              class="check-choice"
            >
              <!--suppress HtmlUnknownAttribute -->
              <input
                type="checkbox"
                :aria-label="table.caption + ' · ' + column.label"
                :checked="column.count === column.keys.length"
                :indeterminate.prop="column.count > 0 && column.count < column.keys.length"
                @change="toggleColumn(column.keys)"
              >{{ column.label }}
            </label>
            <template v-else>
              {{ column.label }}
            </template>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in table.rows"
          :key="row.label"
        >
          <th scope="row">
            {{ row.label }}
          </th>
          <td
            v-for="(cell, index) in row.cells"
            :key="index"
          >
            <template
              v-for="(part, partIndex) in cell"
              :key="partIndex"
            >
              <span v-if="partIndex">{{ ' ' }}</span><label
                v-if="part.key && selectable?.has(part.key)"
                class="check-choice"
              >
                <input
                  v-model="selected"
                  type="checkbox"
                  :aria-label="part.prompt + ' · ' + part.text"
                  :value="part.key"
                >{{ part.text }}
              </label><span
                v-else
                :class="{ missing: part.missing }"
              >{{ part.text }}</span><span
                v-if="part.starting"
                class="starting-marker"
                role="img"
                aria-label="Starting form (lemma)"
                title="Starting form (lemma)"
              >ℓ</span>
            </template>
          </td>
        </tr>
      </tbody>
    </table>
    <p
      v-if="language === 'de' && word.pos === 'noun'"
      class="starting-legend"
    >
      <span aria-hidden="true">ℓ</span> Starting form (lemma)
    </p>
  </div>
</template>

<style scoped>
.table-scroll { overflow-x: auto; margin-block-start: var(--space-3); }
table { border-collapse: collapse; width: 100%; text-align: left; }
caption { text-align: left; font-weight: 600; margin-bottom: var(--space-2); }
th, td { padding: var(--space-2); border-bottom: 1px solid var(--color-line); vertical-align: top; }
label.check-choice { cursor: pointer; }
.missing { color: var(--color-ink-muted); }
.starting-marker { color: var(--color-ink-muted); font-size: 0.8em; margin-inline-start: 0.2em; vertical-align: super; }
.starting-legend { color: var(--color-ink-muted); font-size: 0.875em; margin-block: var(--space-2) 0; }
</style>