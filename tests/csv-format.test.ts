import { describe, expect, it } from 'vitest'
import type { FileNote as Note } from '../src/infra/importExport/csv'
import { readNotes, writeNotes } from '../src/infra/importExport/csv'

const notes: Note[] = [
  { id: 'id,"\n1', schemaVersion: 2, targetText: 'bonjour\r\n"ami"\t!', meaning: '=formula,\ntext', baseLanguageCode: 'de', targetLanguageCode: 'fr', context: '', source: 'a\rb', tags: ['', 'a,b', '"\n\t'] },
  { id: '', schemaVersion: -0, targetText: '', meaning: '', baseLanguageCode: 'de', targetLanguageCode: 'en', tags: [] },
]

describe('versioned note CSV/TSV', () => {
  it.each([',', '\t'] as const)('round trips every field with delimiter %j', (delimiter) => {
    expect(readNotes(writeNotes(notes, delimiter), delimiter)).toStrictEqual(notes)
    expect(readNotes(writeNotes([], delimiter), delimiter)).toEqual([])
  })

  it('accepts CRLF and LF records and an optional final record terminator', () => {
    const text = writeNotes([{ id: '1', schemaVersion: 1, targetText: 'a', meaning: 'b', baseLanguageCode: 'de', targetLanguageCode: 'en', tags: [] }])
    expect(readNotes(text.replace(/\r\n/g, '\n').trimEnd())).toHaveLength(1)
    expect(readNotes(text)).toHaveLength(1)
  })

  it.each([
    '', 'wrong,header', 'eidetic-notes-v1,id,schemaVersion,targetText,meaning,targetLanguageCode,baseLanguageCode,context,source,tags',
    '"unterminated', 'a"b', '"a"x',
  ])('rejects invalid input %j', (text) => {
    expect(() => readNotes(text)).toThrow()
  })

  it('rejects malformed rows and invalid encoded values without returning partial results', () => {
    const header = 'eidetic-notes-v2,id,schemaVersion,targetText,meaning,targetLanguageCode,baseLanguageCode,context,source,tags\r\n'
    for (const row of [
      '1,1,a,b,en,de,null,null,[]',
      ',1,1,a,b,en,de,null,null,[],extra',
      ',1,NaN,a,b,en,de,null,null,[]',
      ',1,9007199254740993,a,b,en,de,null,null,[]',
      ',1,1,a,b,en,de,missing,null,[]',
      ',1,1,a,b,en,de,null,null,"[1]"',
      ',1,1,a,b,en,de,null,null,[]\r\n\r\n',
    ]) expect(() => readNotes(header + row)).toThrow()
  })

  it('includes the record number and original error message', () => {
    const header = 'eidetic-notes-v2,id,schemaVersion,targetText,meaning,targetLanguageCode,baseLanguageCode,context,source,tags\r\n'
    expect(() => readNotes(header + ',1,NaN,a,b,en,de,null,null,[]')).toThrow('Invalid note record 2: Invalid schema version')
    expect(() => readNotes(header + ',1,1,a,b,en,de,null,null,"[1]"')).toThrow('Invalid note record 2: Invalid encoded values')
    const invalidJson = 'missing'
    let jsonMessage = ''
    try { JSON.parse(invalidJson) } catch (error) { jsonMessage = (error as Error).message }
    expect(() => readNotes(header + `,1,1,a,b,en,de,${invalidJson},null,[]`)).toThrow(`Invalid note record 2: ${jsonMessage}`)
  })

  it('identifies invalid value columns and preserves JSON errors as causes', () => {
    const header = 'eidetic-notes-v2,id,schemaVersion,targetText,meaning,targetLanguageCode,baseLanguageCode,context,source,tags\r\n'
    for (const [row, column] of [
      [',1,NaN,a,b,en,de,null,null,[]', 'schemaVersion'],
      [',1,1,a,b,en,de,1,null,[]', 'context'],
      [',1,1,a,b,en,de,null,1,[]', 'source'],
      [',1,1,a,b,en,de,null,null,"[1]"', 'tags'],
    ]) expect(() => readNotes(header + row)).toThrow(`(column ${column})`)
    try {
      readNotes(header + ',1,1,a,b,en,de,null,missing,[]')
      expect.fail('Expected invalid JSON to fail')
    } catch (error) {
      expect((error as Error).message).toContain('(column source)')
      expect((error as Error & { cause: unknown }).cause).toBeInstanceOf(SyntaxError)
    }
  })

  it('identifies the CSV column and input character for syntax errors', () => {
    const text = 'targetText,meaning\n"multi\nline",bad"quote'
    expect(() => readNotes(text)).toThrow(`Invalid note record 2: Invalid quoted field (column 2, character ${text.indexOf('"quote') + 1})`)
    const unterminated = 'targetText,meaning\na,"unfinished'
    expect(() => readNotes(unterminated)).toThrow(`Unterminated quoted field (column 2, character ${unterminated.length + 1})`)
  })

  it.each([',', '\t'] as const)('reports logical record numbers for syntax errors with delimiter %j', (delimiter) => {
    const valid = writeNotes([notes[0]!], delimiter)
    for (const [row, message] of [
      ['bad"quote', 'Invalid quoted field'],
      ['"closed"extra', 'Invalid quoted field'],
      ['"unterminated', 'Unterminated quoted field'],
      ['bare\rreturn', 'Bare carriage return outside quoted field'],
    ]) {
      expect(() => readNotes(valid + row, delimiter)).toThrow(`Invalid note record 3: ${message}`)
    }
    expect(() => readNotes('"unterminated', delimiter)).toThrow('Invalid note record 1: Unterminated quoted field')
  })

  it('rejects invalid note data and unknown fields rather than dropping them', () => {
    expect(() => writeNotes([{ ...notes[0]!, schemaVersion: Infinity }])).toThrow()
    expect(() => writeNotes([{ ...notes[0]!, extra: 'lost' } as Note])).toThrow()
    expect(() => writeNotes([{ ...notes[0]!, tags: [1] } as unknown as Note])).toThrow()
  })
})