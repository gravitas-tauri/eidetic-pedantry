// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { createApp, h } from 'vue'
import { inflectedForms as german } from '../src/core/grammar/de/inflectedForms'
import { inflectedForms as french } from '../src/core/grammar/fr/inflectedForms'
import type { Lexeme } from '../src/core/lexicon'
import InflectedFormsTable from '../src/modules/lexicon/InflectedFormsTable.vue'
import { makeLexeme } from './fixtures'

let cleanup = () => {}
afterEach(() => cleanup())

function render(language: 'de' | 'fr', word: Lexeme) {
  const root = document.createElement('div')
  const results = language === 'de' ? german(word) : french(word)
  const app = createApp({ render: () => h(InflectedFormsTable, { language, word, results }) })
  app.mount(root)
  cleanup = () => app.unmount()
  return root
}

it('places German noun articles, alternatives and missing reasons in case cells', () => {
  const root = render('de', makeLexeme({ lemma: 'Umgebung', pos: 'noun', gender: 'f', forms: { pl: ['Umgebungen', 'Varianten'] } }))
  const rows = root.querySelectorAll('tbody tr')
  const starting = rows[0]?.querySelector('td')
  expect(starting?.textContent).toContain('die Umgebung')
  expect(starting?.textContent).not.toContain('Starting form:')
  expect(starting?.querySelector('[aria-label="Starting form (lemma)"]')).not.toBeNull()
  expect(root.textContent).toContain('Starting form (lemma)')
  expect(rows[0]?.textContent).toContain('die Umgebungen, Varianten')
  expect(rows[2]?.querySelectorAll('td')[1]?.textContent).toContain('den Missing form')
  expect(rows[2]?.querySelector('.missing')?.textContent).toBe('Missing form')
})

it('places German verb subjects and missing perfect reasons in tense columns', () => {
  const root = render('de', makeLexeme({ lemma: 'machen', pos: 'verb', tags: ['aux:haben'], forms: { 'ind.pres.1.sg': ['mache'] } }))
  expect(root.querySelector('thead')?.textContent).toContain('PräsensPräteritumPerfektPlusquamperfektFutur I')
  const cells = root.querySelectorAll('tbody tr:first-child td')
  expect(cells[0]?.textContent).toBe('mache')
  expect(cells[2]?.textContent).toBe('Missing past participle')
  expect(cells[3]?.textContent).toBe('Missing past participle')
  expect(cells[4]?.textContent).toBe('werde machen')
})

it('separates German adjective declensions and preserves alternatives', () => {
  const root = render('de', makeLexeme({ lemma: 'gut', pos: 'adj', forms: { 'weak.dat.pl': ['den guten', 'den besseren'] } }))
  const tables = root.querySelectorAll('table')
  expect(tables).toHaveLength(3)
  expect(tables[1]?.querySelector('caption')?.textContent).toContain('Weak')
  expect(tables[1]?.querySelectorAll('tbody tr')[2]?.querySelectorAll('td')[3]?.textContent).toBe('den guten, den besseren')
})

it('shows French agreement positions and supported verb tables', () => {
  const adjective = render('fr', makeLexeme({ pos: 'adj', forms: { 'f.sg': ['bonne'], 'f.pl': ['bonnes'] } }))
  expect(adjective.querySelector('tbody tr')?.textContent).toContain('Not offered')
  expect(adjective.querySelectorAll('tbody tr')[1]?.textContent).toContain('bonnebonnes')
  cleanup()
  const verb = render('fr', makeLexeme({ lemma: 'aimer', pos: 'verb', tags: ['aux:avoir'], forms: { 'ind.pres.1.sg': ['aime'], 'ptcp.past': ['aimé'] } }))
  const cells = verb.querySelectorAll('tbody tr:first-child td')
  expect(cells[0]?.textContent).toBe('j’aime')
  expect(cells[1]?.textContent).toBe('j’ai aimé')
})