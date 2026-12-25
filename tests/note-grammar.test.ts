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
import { makeDeckEvent, makeLexeme, makeNote, makeNoteEvents } from './fixtures'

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

it('splits only the target column before checking duplicates and blocks conflicting contexts', () => {
  const file = readNoteFile('de,fr,context,source\ndie Tuareg,les Touaregs (m./f. pl.),example,book\ndie Tuareg,les Touaregs (m. pl.),other,other')
  const plan = planImport(file.rows, [], pair, file.headerPair)
  expect(plan.problems[0]?.reason).toContain('Conflicting contexts')
  expect(planImport(file.rows, [], file.headerPair!, file.headerPair).notes[0]).toMatchObject({ targetText: 'die Tuareg', meaning: 'les Touaregs (m./f. pl.)' })
})

it('checks the sample offline against local files and selects explicit noun matches and retains alternatives', async () => {
  const file = readNoteFile(await readFile('data/fr-de/a-plus-2-unite-2.csv', 'utf8'))
  const plan = planImport(file.rows, [], pair, file.headerPair)
  const lexicon = fetchLexicon({
    baseUrl: 'public/', online: () => true, reportError: vi.fn(),
    fetch: async url => new Response(await readFile(String(url), 'utf8')),
  })
  const result = await checkImport(plan, 'fr', lexicon, new AbortController().signal)
  expect(result).toMatchObject({ linked: 52, several: 6, none: 3, skipped: 11, confirmation: 0 })
  if (typeof result === 'string') throw new Error(result)
  expect(result.plan.notes).toHaveLength(72)
  expect(result.plan.notes.find(n => n.number === 30)).toMatchObject({ targetText: 'impérial', grammar: { pos: 'adj' } })
  expect(result.checks.get(30)?.selectedId).toBe('fr:impérial:adj')
  expect(result.checks.get(34)?.selectedId).toBe('fr:artisan:noun:m')
  expect(result.checks.get(-34)?.selectedId).toBe('fr:artisane:noun:f')
  expect(result.plan.notes.filter(n => n.number === 34).map(n => [n.targetText, n.meaning])).toEqual([
    ["l'artisan", 'der Handwerker, der Handwerksmeister'], ["l'artisane", 'die Handwerkerin, die Handwerksmeisterin'],
  ])
  expect(result.plan.notes.filter(n => n.number === 18)).toMatchObject([{ targetText: "l'Arabe", meaning: 'der Araber / die Araberin' }])
  for (const [text, lemma] of [['les Touaregs', 'touareg'], ['les Berbères', 'Berbère']] as const) {
    const row = plan.notes.find(note => note.targetText === text)!
    expect(row.grammar).toEqual(grammar)
    const check = result.checks.get(row.number)!
    expect(check.link).toBe(true)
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

it('validates the German source before reducing duplicates and checking the local lexicon', async () => {
  const source = await readFile('data/de-en/de-100-verbs.csv', 'utf8')
  const file = readNoteFile(source)
  expect(file.ignoredColumns).toEqual([])
  const malformed = readNoteFile(source.replace('\nlaufen,', '\nlaufen,,'))
  const blocked = planImport(malformed.rows, [], malformed.headerPair!)
  const line = file.rows.find(row => row.targetText === 'laufen')!.number
  expect(blocked.problems).toEqual([{ number: line, reason: expect.stringContaining(`Line ${line}, character`) }])
  const plan = planImport(file.rows, [], file.headerPair!)
  expect(plan.problems).toEqual([])
  expect(plan.notes).toHaveLength(181)
  expect(plan.removals).toHaveLength(0)
  const word = (text: string) => plan.notes.find(n => n.targetText === text)!
  expect(word('anfangen').grammar).toEqual({ pos: 'verb', separable: 'yes' })
  for (const text of ['erinnern', 'fühlen']) expect(word(text).grammar).toEqual({ pos: 'verb', reflexive: 'yes' })
  expect(plan.notes.filter(n => n.targetText === 'laufen').map(n => n.meaning)).toEqual(['to run', 'to run/walk'])
  const duplicates = readNoteFile('de,en,part of speech\nerinnern,to remember, verb\nfühlen,to feel,verb\nanfangen,to begin,verb\narbeiten,to work,verb\narbeiten,to work,verb\nanfangen,to begin,verb.separable\nerinnern,to remember,verb.reflexive\nfühlen,to feel,verb.reflexive')
  const reduced = planImport(duplicates.rows, [], file.headerPair!)
  expect(reduced.removals.map(({ removed, kept }) => [removed.number, kept?.number])).toEqual([[2, 8], [3, 9], [4, 7], [6, 5]])
  const lexicon = fetchLexicon({
    baseUrl: 'public/', online: () => true, reportError: vi.fn(),
    fetch: async url => new Response(await readFile(String(url), 'utf8')),
  })
  const result = await checkImport(plan, 'de', lexicon, new AbortController().signal)
  if (typeof result === 'string') throw new Error(result)
  expect(result).toMatchObject({ linked: 171, several: 9, none: 1, skipped: 0, confirmation: 0 })
  expect(result.checks.get(word('essen').number)?.selectedId).toBe('de:essen:verb')
  expect(result.checks.get(word('anfangen').number)?.selectedId).toBe('de:anfangen:verb')
  expect(result.checks.get(word('erinnern').number)?.selectedId).toBe('de:erinnern:verb')
})

it('rejects invalid hints, including on duplicates, and requires explicit exclusion on reversal', () => {
  const file = readNoteFile('de,en,grammar\ngehen,go,verb\ngehen,go,verb.refelxive\nHaus,house,noun.separable')
  const plan = planImport(file.rows, [], file.headerPair!)
  expect(plan.problems.map(p => p.number)).toEqual([3, 4])
  expect(plan.problems[0]?.reason).toContain('Line 3, character 15, field 3 (grammar)')
  const reverse = { targetLanguageCode: 'en', baseLanguageCode: 'de' }
  expect(planImport(file.rows, [], reverse, file.headerPair).problems).toHaveLength(3)
  const ignored = planImport(file.rows, [], reverse, file.headerPair, true)
  expect(ignored.problems).toEqual([])
  expect(ignored.notes[0]?.grammar).toBeUndefined()
  expect(() => readNoteFile('de,en,pos,grammar\ngehen,go,verb,verb')).toThrow('Repeated grammar')
})

it('merges complementary hints and rejects conflicting gender even with a generic first row', () => {
  const file = readNoteFile('fr,de,pos\ntour,Turm,noun\ntour,Turm,noun.f\ntour,Turm,noun.sg')
  expect(planImport(file.rows, [], pair).notes[0]?.grammar).toEqual({ pos: 'noun', gender: 'f', number: 'sg' })
  const conflict = planImport([...file.rows, { ...file.rows[0]!, number: 5, compact: 'noun.m' }], [], pair)
  expect(conflict.problems[0]?.reason).toContain('Conflicting gender')
})

it('preserves unverified alternatives through app file round trips', () => {
  const text = 'impérial/impériale / impériaux (m. pl. adj.)'
  const file = readNoteFile('fr,de\n' + text + ',kaiserlich')
  const note = planImport(file.rows, [], pair).notes[0]!
  expect(note.targetText).toBe(text)
  const restored = readNotes(writeNotes([{ ...pair, id: 'test', schemaVersion: 2, targetText: text, meaning: note.meaning, tags: [], grammar: note.grammar }]))[0]!
  expect(pack.clean(restored.targetText, restored.grammar)).toEqual({ kind: 'not-a-word' })
})

it('keeps literal wording when editing other content and recognises German template separation', () => {
  const targetText = 'marocain/marocaine (adj.)'
  expect(targetContent('fr', targetText, { literal: 'yes' })).toEqual({ targetText, grammar: { literal: 'yes' } })
  const entry = languagePack('de')!.fromWiktextract({
    word: 'abholen', lang_code: 'de', pos: 'verb', senses: [{ tags: ['weak'] }],
    head_templates: [{ name: 'de-verb', args: { 1: 'ab.holen' } }],
  })
  expect(entry).toMatchObject({ lexeme: { tags: expect.arrayContaining(['separable']) } })
})

it('preserves alternatives before a French placeholder without linking the first verb', async () => {
  const text = 'former/créer qn/qc'
  const plan = planImport(readNoteFile('fr,de\n' + text + ',bilden').rows, [], pair)
  const candidates = vi.fn(async () => ({ kind: 'ok' as const, version: '2026-10-01', value: [makeLexeme({ lemma: 'former', pos: 'verb' })] }))
  const result = await checkImport(plan, 'fr', { candidates, manifest: vi.fn(), currentManifest: vi.fn(), lexeme: vi.fn() }, new AbortController().signal)
  expect(result).toMatchObject({ skipped: 1, linked: 0 })
  expect(candidates).not.toHaveBeenCalled()
  const row = plan.notes[0]!
  const saved = writeNotes([{ ...pair, id: 'n', schemaVersion: 2, targetText: row.targetText, meaning: row.meaning, grammar: row.grammar, tags: [] }])
  expect(pack.clean(text, readNotes(saved)[0]?.grammar)).toEqual({ kind: 'not-a-word' })
})

it('round trips saved app fields even when compact input would reject the combination', () => {
  const note = { ...pair, id: 'n', schemaVersion: 2, targetText: 'parler', meaning: 'sprechen', grammar: { pos: 'verb' as const, gender: 'f' }, tags: [] }
  const result = planImport(readNoteFile(writeNotes([note])).rows, [], pair)
  expect(result.problems).toEqual([])
  expect(result.notes[0]?.grammar).toEqual(note.grammar)
  expect(planImport(readNoteFile('fr,de,pos\nparler,sprechen,verb.f').rows, [], pair).problems).toHaveLength(1)
})

it('requires confirmation for a singular spelling labelled plural but accepts its recorded plural', async () => {
  const file = readNoteFile('de,en,pos\nHaus,houses,noun.pl\nHäuser,houses,noun.pl')
  const plan = planImport(file.rows, [], file.headerPair!)
  const word = makeLexeme({ id: 'de:Haus:noun:n', lemma: 'Haus', gender: 'n', forms: { pl: ['Häuser'] } })
  const result = await checkImport(plan, 'de', {
    candidates: async () => ({ kind: 'ok', version: '2026-10-01', value: [word] }),
    manifest: vi.fn(), currentManifest: vi.fn(), lexeme: vi.fn(),
  }, new AbortController().signal)
  if (typeof result === 'string') throw new Error(result)
  expect(result.checks.get(2)).toMatchObject({ link: false, candidates: [word] })
  expect(result.checks.get(3)?.selectedId).toBe(word.id)
})

it('blocks contradictory recognised annotations but leaves mixed prose alone', () => {
  const file = readNoteFile('fr,de,grammar\nlivre (m. f.),Buch,noun.m\nlivre (m. avec notes),Buch,')
  const result = planImport(file.rows, [], pair)
  expect(result.problems).toEqual([{ number: 2, reason: expect.stringContaining('Conflicting gender') }])
  expect(result.notes[0]?.targetText).toBe('livre (m. avec notes)')
  const german = readNoteFile('de,en\nHaus (sg. pl.),house')
  expect(planImport(german.rows, [], german.headerPair!).problems[0]?.reason).toContain('Conflicting number')
})

it('checks the whole destination group for conflicts even when incoming hints are absent', () => {
  const file = readNoteFile('fr,de\nlivre,Buch\nmaison,Haus')
  const existing = ['m', 'f'].map(gender => makeNote({ id: gender, targetText: 'livre', meaning: 'Buch', grammar: { pos: 'noun', gender } }))
  for (const notes of [existing, [...existing].reverse()]) {
    expect(planImport(file.rows, notes, pair).problems[0]?.reason).toContain('Conflicting gender')
  }
})

it('uses optional content when neither duplicate contains all the other hints', () => {
  const common = { pair, targetText: 'livre', meaning: 'Buch', tags: [] }
  const plan = planImport([
    { ...common, number: 2, grammar: { pos: 'noun', gender: 'm' }, source: 'A' },
    { ...common, number: 3, grammar: { number: 'sg' }, source: 'B', context: 'reading' },
  ], [], pair)
  expect(plan.notes[0]).toMatchObject({ number: 3, source: 'B', grammar: { pos: 'noun', gender: 'm', number: 'sg' } })
})

it('identifies both sides of a conflict with a saved note', () => {
  const file = readNoteFile('fr,de,pos\nlivre,Buch,noun.m')
  const note = makeNote({ targetText: 'livre', meaning: 'Buch', grammar: { pos: 'noun', gender: 'f' } })
  const problem = planImport(file.rows, [note], pair).problems[0]?.reason
  expect(problem).toContain('Line 2, character 12, field 3')
  expect(problem).toContain('"gender":"m"')
  expect(problem).toContain('"gender":"f"')
})

it('leaves editor hints on existing duplicates intact during a simple import', () => {
  const file = readNoteFile('fr,de\nparler,sprechen\nchat,Katze')
  const note = makeNote({ targetText: 'parler', meaning: 'sprechen', source: 'Saved', grammar: { pos: 'verb', gender: 'f' } })
  const plan = planImport(file.rows, [note], pair)
  expect(plan.problems).toEqual([])
  expect(plan.removals[0]?.reason).toContain('Saved')
  expect(plan.notes.map(row => row.targetText)).toEqual(['chat'])
})

it('keeps reflexive hints for expressions with complements', () => {
  const file = readNoteFile('fr,de,pos\nse rendre compte,bemerken,\nse rendre compte,merken,noun')
  const plan = planImport(file.rows, [], pair)
  expect(plan.notes[0]?.grammar).toEqual({ pos: 'verb', reflexive: 'yes' })
  expect(plan.problems[0]?.reason).toContain('Conflicting pos')
})

it('compares headwords without articles and rejects contradictory labels within alternatives', () => {
  const file = readNoteFile("fr,de\nle journaliste (m.) / la journaliste (f.),der Journalist / die Journalistin\nl'artisan (m. f.) / l'artisane (f.),der/die Handwerker/in")
  const plan = planImport(file.rows, [], pair)
  expect(plan.notes.map(n => n.targetText)).toEqual([file.rows[0]!.targetText])
  expect(plan.problems[0]?.reason).toContain('Conflicting gender')
  expect(planImport(file.rows.slice(0, 1), [], { targetLanguageCode: 'de', baseLanguageCode: 'fr' }, pair).notes).toHaveLength(1)
})

it('recognises German reflexive expressions with complements', () => {
  const file = readNoteFile('de,en,pos\nsich Mühe geben,make an effort,noun\nsich auf etwas freuen,look forward to,')
  const plan = planImport(file.rows, [], file.headerPair!)
  expect(plan.notes[0]?.grammar).toEqual({ pos: 'verb', reflexive: 'yes' })
  expect(plan.problems[0]?.reason).toContain('Conflicting pos')
})
