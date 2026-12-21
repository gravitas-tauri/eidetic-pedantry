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
    const file = readNoteFile(` Front ${separator}Back${separator}extra\n"one${separator}two"${separator}answer${separator}ignored`)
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
    expect(() => readNoteFile('front,back\n"bad')).toThrow('record 2')
    expect(() => readNoteFile('front,back,front\na,b,c')).toThrow('Repeated')
  })

  it('prioritises problems and skips NFC duplicates', () => {
    const file = readNoteFile('front,back\né,a\né,a\n,b\nx,y,z')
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
  expect(() => readNoteFile('eidetic-notes-v1,id,schemaVersion,front,back,languageCode,context,source,tags\n,a,1,a,b,de,null,null,[]')).toThrow()
})
