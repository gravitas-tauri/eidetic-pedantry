import { readFile } from 'node:fs/promises'
import { expect, it, vi } from 'vitest'
import { languagePack, targetContent } from '../src/core/grammar'
import { matchesWord, pluralFiles, validIdentity, validLexemeId, classifyCoverage } from '../src/core/lexicon'
import { readNotes, writeNotes } from '../src/infra/importExport/csv'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { readNoteFile } from '../src/infra/importExport/noteFile'
import { fetchLexicon } from '../src/infra/lexicon/fetchLexicon'
import { planImport } from '../src/modules/note-import'
import { checkImport } from '../src/modules/note-import/linking'
import { makeDeckEvent, makeLexeme, makeNoteEvents } from './fixtures'

const pair = { targetLanguageCode: 'fr', baseLanguageCode: 'de' }
const grammar = { pos: 'noun', gender: 'mf', number: 'pl' } as const
const pack = languagePack('fr')!

it('recognises complete annotations and gives explicit choices priority over article hints', () => {
  expect(targetContent('fr', 'les Touaregs (m./f. pl.)')).toEqual({ targetText: 'les Touaregs', grammar })
  expect(targetContent('fr', 'économique (m./f. adj.)')).toEqual({ targetText: 'économique', grammar: { gender: 'mf', pos: 'adj' } })
  expect(targetContent('fr', '(m.)')).toEqual({ targetText: '(m.)' })
  expect(targetContent('fr', 'la livre (f.)', { gender: 'm' }).grammar).toEqual({ pos: 'noun', gender: 'm' })
  expect(pack.clean('la livre', { gender: 'm' })).toMatchObject({ hints: { gender: 'm' } })
  expect(pack.clean('les livres', { number: 'sg' })).toMatchObject({ hints: { plural: false } })
})

it('splits only the target column before checking duplicates and preserves the first grammar', () => {
  const file = readNoteFile('de,fr,context,source\ndie Tuareg,les Touaregs (m./f. pl.),example,book\ndie Tuareg,les Touaregs (m. pl.),other,other')
  const plan = planImport(file.rows, [], pair, file.headerPair)
  expect(plan.duplicates).toBe(1)
  expect(plan.notes).toMatchObject([{ targetText: 'les Touaregs', meaning: 'die Tuareg', grammar, context: 'example', source: 'book' }])
  expect(planImport(file.rows, [], file.headerPair!, file.headerPair).notes[0]).toMatchObject({ targetText: 'die Tuareg', meaning: 'les Touaregs (m./f. pl.)' })
})

it('checks the sample offline against local files and keeps ambiguous plural candidates for review', async () => {
  const file = readNoteFile(await readFile('data/fr-de/a-plus-2-unite-2.csv', 'utf8'))
  const plan = planImport(file.rows, [], pair, file.headerPair)
  const lexicon = fetchLexicon({
    baseUrl: 'public/', online: () => true, reportError: vi.fn(),
    fetch: async url => new Response(await readFile(String(url), 'utf8')),
  })
  const result = await checkImport(plan, 'fr', lexicon, new AbortController().signal)
  expect(result).toMatchObject({ linked: 44, several: 13, none: 3, skipped: 11, confirmation: 0 })
  if (typeof result === 'string') throw new Error(result)
  for (const [text, lemma] of [['les Touaregs', 'touareg'], ['les Berbères', 'Berbère']] as const) {
    const row = plan.notes.find(note => note.targetText === text)!
    expect(row.grammar).toEqual(grammar)
    const check = result.checks.get(row.number)!
    expect(check.link).toBe(false)
    expect(check.candidates.map(item => item.pos)).toEqual(['noun', 'adj'])
    expect(check.candidates[0]!.lemma).toBe(lemma)
    expect(matchesWord(check.candidates[0]!, pack, check.cleanedText)).toBe(true)
  }
  const irregular = await lexicon.candidates('fr', pack.clean('les aulx'))
  expect(irregular).toMatchObject({ kind: 'ok', value: expect.arrayContaining([expect.objectContaining({ lemma: 'ail' })]) })
})

it('indexes only recorded plurals outside the normal file and never guesses a singular', () => {
  const word = makeLexeme({ lemma: 'ail', forms: { pl: ['ails', 'aulx', 'aulx'] } })
  expect(pluralFiles([word], [], pack)).toEqual({ aulx: ['ai'] })
  const query = pack.clean('les ails')
  if (query.kind !== 'word') throw new Error('Expected a word')
  expect(matchesWord(makeLexeme({ lemma: 'ail', forms: {} }), pack, query)).toBe(false)
})

it.each([',', '\t'] as const)('round trips grammar through the app layout with %j', delimiter => {
  const note = { ...pair, id: 'n', schemaVersion: 2, targetText: 'les Touaregs', meaning: 'die Tuareg', tags: [], grammar }
  const text = writeNotes([note], delimiter)
  expect(readNotes(text, delimiter)).toStrictEqual([note])
  expect(planImport(readNoteFile(text).rows, [], pair).notes[0]?.grammar).toEqual(grammar)
  expect(() => readNotes(text.replace('""mf""', '""bad""'), delimiter)).toThrow('column grammar')
})

it('reads v2 app rows without grammar', () => {
  const file = readNoteFile('eidetic-notes-v2,id,schemaVersion,targetText,meaning,targetLanguageCode,baseLanguageCode,context,source,tags\n,n,2,bonjour,hello,fr,en,null,null,[]')
  expect(file.rows[0]?.targetText).toBe('bonjour')
  expect(file.rows[0]?.grammar).toBeUndefined()
})

it('round trips grammar through a backup and rejects unknown values and fields', () => {
  const events = [makeDeckEvent(), ...makeNoteEvents({ note: { grammar } })]
  const text = writeJsonBackup(events, {})
  expect(readJsonBackup(text).events).toEqual(events)
  for (const bad of [text.replace('"mf"', '"unknown"'), text.replace('"gender"', '"unexpected"')]) {
    expect(() => readJsonBackup(bad)).toThrow()
  }
})

it('validates noun IDs and file entries against the language that owns them', () => {
  const french = languagePack('fr')!
  const german = languagePack('de')!
  const neuter = makeLexeme({ id: 'de:Haus:noun:n', lemma: 'Haus', gender: 'n' })
  expect(validIdentity(german, { ...neuter })).toBe(true)
  expect(validIdentity(french, { ...neuter, id: 'fr:Haus:noun:n' })).toBe(false)
  expect(validLexemeId('fr:livre:noun:n')).toBe(false)
  expect(validLexemeId('de:Haus:noun:mf')).toBe(false)
  expect(validLexemeId('fr:arabe:noun:mf')).toBe(true)
  expect(validLexemeId('de:Haus:noun:n')).toBe(true)
  expect(validLexemeId('de:gehen:verb:n')).toBe(false)
  expect(classifyCoverage(german.clean('der Haus'), [neuter])).toEqual({
    status: 'disagreement', detail: 'note says m., lexicon has noun n.',
  })
})

it('uses a bare noun ID for a pack without noun classes', () => {
  const pack = { ...languagePack('fr')!, code: 'en', fields: [] }
  const noun = { id: 'en:house:noun', lemma: 'house', pos: 'noun' }
  expect(validIdentity(pack, noun)).toBe(true)
  expect(validIdentity(pack, { ...noun, gender: 'n' })).toBe(false)
  expect(validIdentity(pack, { ...noun, id: 'en:house:noun:n' })).toBe(false)
})
