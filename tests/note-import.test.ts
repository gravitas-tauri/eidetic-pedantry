import { describe, expect, it } from 'vitest'
import { writeNotes } from '../src/infra/importExport/csv'
import { decodeNoteFile, readNoteFile } from '../src/infra/importExport/noteFile'
import { planImport } from '../src/modules/note-import'

describe('note file import', () => {
  it('decodes supported encodings and rejects invalid text', () => {
    expect(decodeNoteFile(new TextEncoder().encode('été'))).toBe('été')
    expect(decodeNoteFile(new Uint8Array([0xff, 0xfe, 0xe9, 0]))).toBe('é')
    expect(decodeNoteFile(new Uint8Array([0xfe, 0xff, 0, 0xe9]))).toBe('é')
    expect(() => decodeNoteFile(new Uint8Array([0xff]))).toThrow('UTF-8')
    expect(() => decodeNoteFile(new Uint8Array([65, 0]))).toThrow('UTF-8')
  })

  it.each([',', '\t', ';'] as const)('reads simple layout with %s', (separator) => {
    const file = readNoteFile(` Target ${separator}Base${separator}extra\n"one${separator}two"${separator}answer${separator}ignored`)
    expect(file.delimiter).toBe(separator)
    expect(file.ignoredColumns).toEqual(['extra'])
    expect(file.rows[0]?.targetText).toBe(`one${separator}two`)
  })

  it('reads the app format with tags', () => {
    const note = { id: 'a', schemaVersion: 2, targetText: 'a', meaning: 'b', baseLanguageCode: 'en', targetLanguageCode: 'fr', tags: ['tag'] }
    expect(readNoteFile(writeNotes([note])).rows[0]).toMatchObject({ targetText: 'a', tags: ['tag'], pair: { targetLanguageCode: 'fr', baseLanguageCode: 'en' } })
  })

  it('rejects app layout with a semicolon delimiter', () => {
    expect(() => readNoteFile('eidetic-notes-v2;id;schemaVersion;targetText;meaning;targetLanguageCode;baseLanguageCode;context;source;tags\n;a;2;a;b;fr;en;null;null;[]')).toThrow()
  })

  it('rejects blank app-layout records', () => {
    const note = { id: 'a', schemaVersion: 2, targetText: 'a', meaning: 'b', baseLanguageCode: 'en', targetLanguageCode: 'fr', tags: [] }
    expect(() => readNoteFile(`${writeNotes([note])}\n`)).toThrow('record 3')
  })

  it('rejects malformed rows and repeated headers', () => {
    expect(() => readNoteFile('target,base\n"bad')).toThrow('record 2')
    expect(() => readNoteFile('target,base,target\na,b,c')).toThrow('Repeated')
  })

  it('prioritises problems and skips NFC duplicates', () => {
    const file = readNoteFile('target,base\né,a\né,a\n,b\nx,y,z')
    const plan = planImport(file.rows, [], null)
    expect(plan.notes).toHaveLength(1)
    expect(plan.duplicates).toBe(1)
    expect(plan.problems.map((problem) => problem.number)).toEqual([4, 5])
  })
})
it('matches both languages and rejects a single-language file instead of treating it as simple text', () => {
  const pair = { targetLanguageCode: 'de', baseLanguageCode: 'fr' }
  const file = readNoteFile(writeNotes([{ ...pair, id: 'a', schemaVersion: 2, targetText: 'der Lehrer', meaning: 'le professeur', tags: [] }]))
  expect(planImport(file.rows, [], pair).notes).toHaveLength(1)
  expect(planImport(file.rows, [], { ...pair, baseLanguageCode: 'en' }).problems).toHaveLength(1)
  expect(() => readNoteFile('eidetic-notes-v1,id,schemaVersion,target,base,languageCode,context,source,tags\n,a,1,a,b,de,null,null,[]')).toThrow()
})

it.each([',', '\t', ';'])('maps role and language headers with %s', separator => {
  for (const header of ['Base,target', ' de ,French', 'German,FR']) {
    const file = readNoteFile((header + ',context,source,other\ndas Buch,le livre,sentence,book,x').replace(/,/g, separator))
    expect(file.ignoredColumns).toEqual(['other'])
    expect(file.rows[0]).toMatchObject({ context: 'sentence', source: 'book' })
    if (header === 'Base,target') {
      expect(file.rows[0]).toMatchObject({ targetText: 'le livre', meaning: 'das Buch' })
    } else {
      expect(file.headerPair).toEqual({ targetLanguageCode: 'de', baseLanguageCode: 'fr' })
      expect(file.rows[0]).toMatchObject({ targetText: 'das Buch', meaning: 'le livre' })
    }
  }
})

it.each(['fr,French', 'fr,fr', 'fr,de,en', 'target,fr', 'base,target,de', 'fr,context', 'target,source', 'xx,yy'])('rejects invalid headers %s', header => {
  expect(() => readNoteFile(header + '\na,b')).toThrow(/target and base|Repeated/)
})

it('reports ambiguous quoted language headers even when another delimiter fails to parse', () => {
  expect(() => readNoteFile('"fr";"French"\n"a";"b"')).toThrow('Repeated language')
})

it('reports physical character and field positions across multiline records and quoted hints', () => {
  const source = 'fr,de,context\r\na,b,"line\r\nnext"\r\nc,d,e\r\nabc,def,abcdefgh"i'
  expect(() => readNoteFile(source)).toThrow('Line 5, character 17, field 3 (context)')
  const file = readNoteFile('de,en,pos\n😀,go,"verb.bad"\nHaus,house')
  const plan = planImport(file.rows, [], file.headerPair!)
  expect(plan.problems[0]?.reason).toContain('Line 2, character 12, field 3 (pos)')
  expect(plan.problems[1]?.reason).toContain('Line 3, character 11, field 3 (pos)')
})
