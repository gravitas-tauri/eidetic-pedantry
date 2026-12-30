import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { readNoteFile } from '../src/infra/importExport/noteFile'
import { planImport } from '../src/modules/note-import'
import { checkImport } from '../src/modules/note-import/linking'
import { dictionary } from './fixtures/note-import/dictionary'

async function fixture(name: string) {
  const file = readNoteFile(await readFile(`tests/fixtures/note-import/${name}.csv`, 'utf8'))
  if (file.layout === 'simple') expect(file.ignoredColumns).toEqual([])
  return planImport(file.rows, [], file.headerPair ?? file.rows[0]!.pair!)
}

async function preview(language: 'de' | 'fr', omit?: string) {
  const plan = await fixture(language === 'de' ? 'de-en' : 'fr-de')
  expect(plan.problems).toEqual([])
  expect(plan.removals).toEqual([])
  const result = await checkImport(plan, language, dictionary(language, omit), new AbortController().signal)
  if (typeof result === 'string') throw new Error(result)
  return result
}

it('maps German nouns, verbs and adjectives and keeps ambiguous and missing matches distinct', async () => {
  const result = await preview('de')
  const { notes } = result.plan
  expect(notes.map(n => [n.targetText, result.checks.get(n.number)?.selectedId])).toEqual([
    ['das Haus', 'de:Haus:noun:n'], ['die Häuser', 'de:Haus:noun:n'], ['Haus', undefined],
    ['essen', 'de:essen:verb'], ['essen', undefined], ['anfangen', 'de:anfangen:verb'],
    ['sich erinnern', 'de:erinnern:verb'], ['fühlen', 'de:fühlen:verb'],
    ['laufen', 'de:laufen:verb'], ['laufen', 'de:laufen:verb'], ['schnell', 'de:schnell:adj'], ['unbekannt', undefined],
  ])
  expect(result).toMatchObject({ linked: 9, several: 1, confirmation: 1, none: 1, skipped: 0 })
  expect(result.checks.get(5)?.candidates.map(c => c.pos)).toEqual(['verb', 'noun'])
  expect(notes.filter(n => n.targetText === 'laufen').map(n => n.meaning)).toEqual(['to run', 'to run/walk'])
  expect(notes.find(n => n.targetText === 'anfangen')?.grammar).toEqual({ pos: 'verb', separable: 'yes' })
  for (const text of ['sich erinnern', 'fühlen']) {
    expect(notes.find(n => n.targetText === text)?.grammar).toEqual({ pos: 'verb', reflexive: 'yes' })
  }
})

it('uses lookup spelling rules for plural confirmation and preserves manual choices', async () => {
  const file = readNoteFile('de,en,pos\nhaus,houses,noun.pl\nhauser,houses,noun.pl')
  const plan = planImport(file.rows, [], file.headerPair!)
  const result = await checkImport(plan, 'de', dictionary('de'), new AbortController().signal)
  if (typeof result === 'string') throw new Error(result)
  expect(result).toMatchObject({ confirmation: 1, linked: 1 })
  expect(result.checks.get(2)).toMatchObject({ link: false, candidateIds: ['de:Haus:noun:n'] })
  expect(result.checks.get(3)?.selectedId).toBe('de:Haus:noun:n')
})

it('maps French forms and preserves the text of every unresolved expression', async () => {
  const result = await preview('fr')
  const { notes } = result.plan
  expect(notes.map(n => [n.targetText, result.checks.get(n.outputId ?? n.number)?.selectedId])).toEqual([
    ['le tour', 'fr:tour:noun:m'], ['la tour', 'fr:tour:noun:f'], ['tour', undefined],
    ['les Touaregs', 'fr:touareg:noun:mf'], ['les Berbères', 'fr:Berbère:noun:mf'], ['les travaux', 'fr:travail:noun:m'],
    ["l'artisan", 'fr:artisan:noun:m'], ["l'artisane", 'fr:artisane:noun:f'], ["l'Arabe", 'fr:Arabe:noun:mf'],
    ['se perdre (dans qc)', 'fr:perdre:verb'], ['former qn/qc', 'fr:former:verb'], ['faire partie de qc', undefined],
    ['impérial', 'fr:impérial:adj'], ['former/créer qn/qc', undefined], ['des milliers de (personnes/choses)', undefined],
    ['être composé/composée (de qn/qc)', undefined], ['les aulx', 'fr:ail:noun:m'],
  ])
  expect(result).toMatchObject({ linked: 12, several: 1, skipped: 4, none: 0, confirmation: 0 })
  expect(notes.filter(n => n.number === 8).map(n => n.meaning)).toEqual([
    'der Handwerker, der Handwerksmeister', 'die Handwerkerin, die Handwerksmeisterin',
  ])
  expect(notes.find(n => n.targetText === "l'Arabe")?.meaning).toBe('der Araber / die Araberin')
  for (const number of [5, 6]) {
    expect(notes.find(n => n.number === number)?.grammar).toEqual({ pos: 'noun', gender: 'mf', number: 'pl' })
    expect(result.checks.get(number)?.candidates.map(c => c.pos)).toEqual(['noun', 'adj'])
  }
  expect(notes.find(n => n.number === 7)?.grammar).toEqual({ pos: 'noun', gender: 'm', number: 'pl' })
})

it('keeps the full adjective expression without dictionary evidence', async () => {
  const result = await preview('fr', 'fr:impérial:adj')
  expect(result.plan.notes.find(n => n.number === 13)).toMatchObject({
    targetText: 'impérial/impériale / impériaux (m. pl. adj.)', grammar: { literal: 'yes' },
  })
  expect(result.checks.has(13)).toBe(false)
})

it('distinguishes mixed and exclusively separable German verbs in exported notes', async () => {
  const plan = await fixture('app-v3')
  const result = await checkImport(plan, 'de', dictionary('de'), new AbortController().signal)
  if (typeof result === 'string') throw new Error(result)
  expect(result.checks.get(2)?.selectedId).toBe('de:übersetzen:verb')
  expect(result.checks.get(3)?.link).toBe(false)
})

it('prefers more complete duplicates and keeps the first on a tie', async () => {
  const plan = await fixture('duplicates')
  expect(plan.problems).toEqual([])
  expect(plan.removals.map(({ removed, kept }) => [removed.number, kept?.number])).toEqual([[2, 8], [3, 9], [4, 7], [6, 5]])
})

it('identifies every malformed or contradictory row including physical lines after a quoted newline', async () => {
  expect((await fixture('extra-field')).problems).toEqual([{ number: 3, reason: expect.stringContaining('Line 3, character 16, field 4') }])
  expect((await fixture('invalid-de')).problems.map(p => p.number)).toEqual([3, 4, 5, 6, 7])
  const { problems } = await fixture('invalid-fr')
  expect(problems.map(p => p.number)).toEqual([2, 3, 4, 5])
  expect(problems[0]?.reason).toContain('Line 3, character 12, field 3 (pos)')
})

it('keeps unresolved v2 alternatives unlinked while looking up annotated words', async () => {
  const plan = await fixture('app-v2')
  const result = await checkImport(plan, 'fr', dictionary('fr'), new AbortController().signal)
  if (typeof result === 'string') throw new Error(result)
  expect(result).toMatchObject({ skipped: 1, linked: 2, several: 0 })
  expect(result.checks.has(2)).toBe(false)
  expect(result.checks.get(3)?.selectedId).toBe('fr:former:verb')
  // V2 has no structured grammar. It preserves the annotation as text.
  expect(plan.notes[2]).toMatchObject({ targetText: 'les Touaregs (m./f. pl.)', grammar: undefined })
  expect(result.checks.get(4)?.selectedId).toBe('fr:touareg:noun:mf')
  expect(result.checks.get(4)?.candidateIds).toEqual(['fr:touareg:noun:mf', 'fr:touareg:adj'])
})

it('separates French explicit constraints from article, pronoun and complement clues', async () => {
  const plan = await fixture('precedence-fr')
  expect(plan.problems).toEqual([])
  const result = await checkImport(plan, 'fr', dictionary('fr'), new AbortController().signal)
  if (typeof result === 'string') throw new Error(result)
  const row = (number: number) => plan.notes.find(n => n.number === number)!
  const hints = (number: number) => result.checks.get(number)?.cleanedText.hints
  expect(row(2)).toMatchObject({ targetText: 'la tour', grammar: { pos: 'noun', gender: 'f' } })
  expect(result.checks.get(3)?.selectedId).toBe('fr:tour:noun:m')
  expect(row(4).grammar).toEqual({ pos: 'noun', gender: 'm', number: 'pl' })
  expect(row(5).grammar).toEqual({ pos: 'noun' })
  expect(hints(5)).toEqual({ pos: 'noun' })
  expect(result.checks.get(5)?.link).toBe(false)
  expect(row(6).grammar).toBeUndefined()
  expect(result.checks.get(6)?.selectedId).toBe('fr:former:verb')
  expect(hints(6)).toEqual({ pos: 'verb' })
  expect(hints(7)).toEqual({ pos: 'verb' })
  expect(hints(8)).toEqual({})
  expect(hints(9)).toEqual({ pos: 'noun', gender: 'm' })
  expect(row(10).grammar).toEqual({ pos: 'verb' })
  expect(hints(10)).toEqual({ pos: 'verb', reflexive: true })
  expect(hints(11)).toEqual({ pos: 'noun' })
  expect(result.checks.get(12)?.selectedId).toBe('fr:tour:noun:f')
  expect(result.checks.get(12)?.candidateIds).toEqual(['fr:tour:noun:f', 'fr:tour:noun:m'])
  expect(row(13).grammar).toEqual({ pos: 'noun' })
  expect(row(14).grammar).toEqual({ pos: 'noun', literal: 'yes' })
})

it('uses German labels for exclusion and compatible pronouns only for lookup', async () => {
  const plan = await fixture('precedence-de')
  expect(plan.problems).toEqual([])
  const result = await checkImport(plan, 'de', dictionary('de'), new AbortController().signal)
  if (typeof result === 'string') throw new Error(result)
  const hints = (number: number) => result.checks.get(number)?.cleanedText.hints
  expect(plan.notes[0]?.grammar).toEqual({ pos: 'noun', gender: 'n', number: 'sg' })
  expect(hints(3)).toEqual({ pos: 'noun', gender: 'f' })
  expect(plan.notes[2]?.grammar).toEqual({ pos: 'verb' })
  expect(hints(4)).toEqual({ pos: 'verb', reflexive: true })
  expect(hints(5)).toEqual({ pos: 'noun' })
  expect(hints(6)).toEqual({ pos: 'noun', plural: true })
  expect(hints(7)).toEqual({ pos: 'verb' })
  expect(result.checks.get(7)?.selectedId).toBe('de:essen:verb')
  expect(plan.removals[0]?.kept?.grammar).toEqual({ pos: 'noun' })
  expect(hints(9)).toEqual({ pos: 'noun' })
})
