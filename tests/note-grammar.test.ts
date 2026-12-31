import { expect, it, vi } from 'vitest'
import { languagePack, targetContent } from '../src/core/grammar'
import { matchesWord, pluralFiles, validIdentity, validLexemeId, classifyCoverage } from '../src/core/lexicon'
import { readNotes, writeNotes } from '../src/infra/importExport/csv'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { readNoteFile } from '../src/infra/importExport/noteFile'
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
  expect(targetContent('fr', 'la livre (f.)', { gender: 'm' }).error).toBe('Conflicting gender')
  expect(pack.clean('la livre', { gender: 'm' })).toMatchObject({ hints: { gender: 'm' } })
  expect(pack.clean('les livres', { number: 'sg' })).toMatchObject({ hints: { plural: false } })
})

it('splits only the target column before checking duplicates and blocks conflicting contexts', () => {
  const file = readNoteFile('de,fr,context,source\ndie Tuareg,les Touaregs (m./f. pl.),example,book\ndie Tuareg,les Touaregs (m. pl.),other,other')
  const plan = planImport(file.rows, [], pair, file.headerPair)
  expect(plan.problems[0]?.reason).toContain('Conflicting contexts')
  expect(planImport(file.rows, [], file.headerPair!, file.headerPair).notes[0]).toMatchObject({ targetText: 'die Tuareg', meaning: 'les Touaregs (m./f. pl.)' })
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

it('keeps French reflexive wording without turning it into an explicit constraint', () => {
  const file = readNoteFile('fr,de,pos\nse rendre compte,bemerken,\nse rendre compte,merken,noun')
  const plan = planImport(file.rows, [], pair)
  expect(plan.problems).toEqual([])
  expect(plan.notes.map(n => n.grammar)).toEqual([undefined, { pos: 'noun' }])
  expect(plan.notes.map(n => n.targetText)).toEqual(['se rendre compte', 'se rendre compte'])
})

it('compares headwords without articles and rejects contradictory labels within alternatives', () => {
  const file = readNoteFile("fr,de\nle journaliste (m.) / la journaliste (f.),der Journalist / die Journalistin\nl'artisan (m. f.) / l'artisane (f.),der/die Handwerker/in")
  const plan = planImport(file.rows, [], pair)
  expect(plan.notes.map(n => n.targetText)).toEqual([file.rows[0]!.targetText])
  expect(plan.problems[0]?.reason).toContain('Conflicting gender')
  expect(planImport(file.rows.slice(0, 1), [], { targetLanguageCode: 'de', baseLanguageCode: 'fr' }, pair).notes).toHaveLength(1)
})

it('keeps German reflexive wording without turning it into an explicit constraint', () => {
  const file = readNoteFile('de,en,pos\nsich Mühe geben,make an effort,noun\nsich auf etwas freuen,look forward to,')
  const plan = planImport(file.rows, [], file.headerPair!)
  expect(plan.problems).toEqual([])
  expect(plan.notes.map(n => n.grammar)).toEqual([{ pos: 'noun' }, undefined])
  expect(plan.notes.map(n => n.targetText)).toEqual(['sich Mühe geben', 'sich auf etwas freuen'])
})

it('consolidates phrases using only explicit hints regardless of duplicate order', () => {
  for (const phrase of ['faire partie de qc', 'prendre soin de qn/qc']) {
    const file = readNoteFile(`fr,de,pos\n${phrase},Ausdruck,noun\n${phrase},Ausdruck,`)
    for (const rows of [file.rows, [...file.rows].reverse()]) {
      const plan = planImport(rows, [], pair)
      expect(plan.problems).toEqual([])
      expect(plan.notes).toMatchObject([{ targetText: phrase, grammar: { pos: 'noun' } }])
    }
    expect(pack.clean(phrase).kind).toBe('not-a-word')
  }
})

it('validates recognised noun evidence before literal fallback and shows both originals on expansion', () => {
  const file = readNoteFile('fr,de,pos\nacteur (m.) / actrice (f.),Person,verb\nchat/chien (m.),Tier,noun.f\nacteur (m.) / actrice (f.),der/die Schauspieler/in,noun')
  const plan = planImport(file.rows, [], pair)
  expect(plan.problems.map(p => p.number)).toEqual([2, 3])
  expect(plan.changes[0]).toContain('acteur (m.) / actrice (f.) — der/die Schauspieler/in → acteur — der Schauspieler / actrice — die Schauspielerin')
})

it('checks common part of speech even when noun alternatives share a spelling', () => {
  const file = readNoteFile('fr,de,pos\nle journaliste (m.) / la journaliste (f.),der Journalist / die Journalistin,verb\nle journaliste (m. sg.) / la journaliste (f.),Person,verb')
  expect(planImport(file.rows, [], pair).problems.map(p => p.number)).toEqual([2, 3])
})

it('narrows noun.mf to each paired output while rejecting a single gender', () => {
  for (const translation of ['der Schauspieler / die Schauspielerin', 'die Schauspielerin / der Schauspieler']) {
    const row = 'acteur (m.) / actrice (f.),' + translation
    const file = readNoteFile(`fr,de,pos\n${row},noun.mf\n${row},noun.m\n${row},noun.f`)
    const plan = planImport(file.rows, [], pair)
    expect(plan.problems.map(p => p.number)).toEqual([3, 4])
    expect(plan.notes.map(n => [n.grammar?.gender, n.meaning])).toEqual([['m', 'der Schauspieler'], ['f', 'die Schauspielerin']])
  }
})

it('checks each literal alternative against column hints independently', () => {
  const file = readNoteFile('fr,de,pos\nle journaliste (m.) / la journaliste (f.),Person,noun.m\nchat (m.) / chien (m.),Tier,noun.f\nle journaliste (m.) / la journaliste (f.),Person,noun.mf')
  const plan = planImport(file.rows, [], pair)
  expect(plan.problems.map(p => p.number)).toEqual([2, 3])
  expect(plan.notes[0]?.grammar).toMatchObject({ literal: 'yes', gender: 'mf' })
})

it('does not promote pronouns or placeholders inside literal alternatives', () => {
  for (const [language, expression] of [['de', 'sich freuen / sich ärgern'], ['fr', 'former qn/qc / aider qn']]) {
    const file = readNoteFile(`${language},en,pos\n${expression},example,noun\n${expression},example,`)
    const plan = planImport(file.rows, [], file.headerPair!)
    expect(plan.problems).toEqual([])
    expect(plan.notes).toMatchObject([{ targetText: expression, grammar: { pos: 'noun', literal: 'yes' } }])
  }
})

it('reports internal German label conflicts and preserves French singular labels per output', () => {
  const file = readNoteFile('de,en\nHaus (m. f.) / Gebäude,building')
  expect(planImport(file.rows, [], file.headerPair!).problems[0]?.reason).toContain('Conflicting gender')
  const nouns = readNoteFile('fr,de\nactrice (f. sg.) / acteur (m. sg.),der/die Schauspieler/in')
  expect(planImport(nouns.rows, [], pair).notes.map(n => n.grammar)).toEqual([
    { pos: 'noun', gender: 'm', number: 'sg' }, { pos: 'noun', gender: 'f', number: 'sg' },
  ])
})

it('checks a shared placeholder without linking the first verb or misreading elided si', () => {
  const file = readNoteFile("fr,de,pos\nformer/créer qn/qc,ausbilden,noun\nformer/créer qn/qc,formen,verb\ns’il vous plaît,bitte,\ns'ils veulent,wenn sie wollen,\ns’habiller,sich anziehen,")
  const plan = planImport(file.rows, [], pair)
  expect(plan.problems).toEqual([])
  expect(plan.notes.map(n => n.grammar)).toEqual([
    { literal: 'yes', pos: 'noun' }, { literal: 'yes', pos: 'verb' }, undefined, undefined, undefined,
  ])
  expect(pack.clean('s’habiller')).toMatchObject({ hints: { pos: 'verb', reflexive: true } })
  expect(pack.clean('s’il vous plaît').kind).toBe('not-a-word')
})

it('skips unmarked alternatives in app files while looking up a single textbook verb', async () => {
  const notes = ['former/créer qn/qc', 'former qn/qc', 'les Touaregs (m./f. pl.)'].map((targetText, i) => ({
    ...pair, id: String(i), schemaVersion: 2, targetText, meaning: 'bilden', tags: [],
  }))
  const plan = planImport(readNoteFile(writeNotes(notes)).rows, [], pair)
  const candidates = vi.fn(async () => ({ kind: 'ok' as const, version: '2026-10-01', value: [makeLexeme({ lemma: 'former', pos: 'verb' })] }))
  const result = await checkImport(plan, 'fr', { candidates, manifest: vi.fn(), currentManifest: vi.fn(), lexeme: vi.fn() }, new AbortController().signal)
  expect(result).toMatchObject({ skipped: 1, linked: 1, confirmation: 1 })
  expect(candidates).toHaveBeenCalledTimes(2)
  expect(plan.notes.map(n => n.targetText)).toEqual(notes.map(n => n.targetText))
})

it('gives explicit noun labels priority over a reflexive clue in a pair', () => {
  const file = readNoteFile('fr,de\nse lever (m.) / actrice (f.),der/die Schauspieler/in')
  const plan = planImport(file.rows, [], pair)
  expect(plan.problems).toEqual([])
  expect(plan.notes.map(n => n.grammar)).toEqual([{ pos: 'noun', gender: 'm' }, { pos: 'noun', gender: 'f' }])
})

it('checks compact and partly spaced alternatives without splitting gender labels', () => {
  for (const separator of ['/', ' /', '/ ']) {
    const file = readNoteFile(`fr,de,pos\nacteur (m.)${separator}actrice (f.),Person,noun.m\naimer${separator}s’aimer,lieben,noun.m\nles Touaregs (m./f. pl.),Tuareg,noun.mf`)
    const plan = planImport(file.rows, [], pair)
    expect(plan.problems.map(p => p.number)).toEqual([2])
    expect(plan.notes[0]?.grammar).toEqual({ pos: 'noun', gender: 'm', literal: 'yes' })
  }
})

it('keeps a third unresolved headword literal in either direction', () => {
  const file = readNoteFile('fr,de\nami/copain (m.) / amie (f.),der Freund / die Freundin')
  for (const direction of [pair, { targetLanguageCode: 'de', baseLanguageCode: 'fr' }]) {
    const plan = planImport(file.rows, [], direction, pair)
    expect(plan.notes).toHaveLength(1)
    expect(plan.notes[0]?.grammar).toEqual({ literal: 'yes' })
    expect([plan.notes[0]?.targetText, plan.notes[0]?.meaning]).toContain(file.rows[0]!.targetText)
  }
})

it('locates conflicting hints across physical lines in simple and app files', () => {
  const file = readNoteFile('fr,de,pos\nlivre (f.),"ein\nBuch",noun.m')
  const reason = planImport(file.rows, [], pair).problems[0]?.reason
  expect(reason).toContain('Line 3, character 12, field 3 (pos)')
  expect(reason).toContain('noun.m')
  expect(reason).toContain('Line 2, character 1, field 1 (fr): livre (f.)')
  const notes = ['m', 'f'].map(gender => ({
    ...pair, id: gender, schemaVersion: 2, targetText: 'livre', meaning: 'ein\nBuch', tags: [], grammar: { gender },
  }))
  const conflict = planImport(readNoteFile(writeNotes(notes)).rows, [], pair).problems[0]?.reason
  expect(conflict).toMatch(/Line 3, character \d+, field 11 \(grammar\)/)
  expect(conflict).toMatch(/Line 5, character \d+, field 11 \(grammar\)/)
})
