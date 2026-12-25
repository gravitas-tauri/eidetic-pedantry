// node scripts/split-de-500.mjs [--keep-labels] [output-directory]
// Reads data/de-en/de-500-worten.txt, one entry per line:
// <number>. <German expression> (<part of speech>) <English meaning>
// Nouns include an article and optional plural ending, e.g. 89. Beispiel, das, -e (noun) example
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import console from 'node:console'
import process from 'node:process'
import { URL, fileURLToPath } from 'node:url'

const input = fileURLToPath(new URL('../data/de-en/de-500-worten.txt', import.meta.url))
const args = process.argv.slice(2)
const keepLabels = args.includes('--keep-labels')
const directories = args.filter(arg => arg !== '--keep-labels')
if (directories.length > 1 || directories[0]?.startsWith('-')) throw new Error('Expected [--keep-labels] [output-directory]')
const output = directories[0] ?? dirname(input)
const gender = { der: 'm', die: 'f', das: 'n' }
const categories = new Set(['adj', 'adv', 'art', 'conj', 'det', 'noun', 'num', 'part', 'prep', 'pron', 'verb'])

// Expand the list's English shorthand while retaining the two uses of each adjective.
const mixedMeanings = new Map([
  ['natürlich', 'natural; naturally, of course'],
  ['gleich', 'same, equal; right away, just'],
  ['wirklich', 'real, actual; really, actually'],
  ['wahrscheinlich', 'probable; probably'],
  ['plötzlich', 'sudden; suddenly'],
  ['persönlich', 'personal; personally'],
])

function category(label) {
  if (label.startsWith('poss. adj.')) return 'poss'
  if (label === 'pred. adj./adv.') return 'adv'
  if (label === 'adj./adv.') return 'adj'
  // Group pronoun subtypes together. Keep combined categories distinct.
  const types = label.split('/').map(part => part.trim().replaceAll('.', '').split(/\s+/).pop())
  if (types.some(type => !categories.has(type))) return
  return [...new Set(types)].sort().join('-')
}

function noun(text, plural) {
  const parts = text.split(/\s+\/\s+/).map(part => {
    const match = /^(.+?),?\s+(der|die|das|der\/das)(?:\s*,?\s+.+)?$/u.exec(part)
    if (!match) throw new Error('Unrecognised noun: ' + part)
    const [, lemma, article] = match
    return { de: article + ' ' + lemma, gender: gender[article] }
  })
  const de = parts.map(part => part.de).join(' / ')
  const g = parts[0].gender
  const pos = plural ? 'noun.pl' : g && parts.every(part => part.gender === g) ? 'noun.' + g : 'noun'
  return [de, pos]
}

function parse(line, number) {
  const prefix = number + '. '
  if (!line.startsWith(prefix)) throw new Error('Expected entry ' + number)
  const text = line.slice(prefix.length)
  // Only the first POS governs the row. Preserve subsequent senses and usage notes.
  const marker = [...text.matchAll(/ \(([^()]+)\)(?=\s)/gu)].find(match => category(match[1]))
  let de, en, label
  if (marker) {
    de = text.slice(0, marker.index).trim()
    en = text.slice(marker.index + marker[0].length).trim()
    label = marker[1]
    if (/^.+, (der|die|das), -/u.test(de) && category(label) !== 'noun') {
      console.warn('Entry ' + number + ': using noun structure instead of ' + label)
      label = 'noun'
    }
  } else {
    // Six unlabelled nouns, e.g. "Fall, der, -(ä)-e, fall, case".
    const match = /^(.+?, (?:der|die|das),? -\S+?),?\s+(.+)$/u.exec(text)
    if (!match) throw new Error('Missing part of speech at entry ' + number)
    ;[, de, en] = match
    label = 'noun'
    console.warn('Entry ' + number + ': inferred noun from article and ending')
  }
  if (!de || !en) throw new Error('Missing text at entry ' + number)
  const type = category(label)
  // The app rejects unsupported explicit hints. Keep the grouping in the filename.
  let pos = keepLabels ? label : ''
  if (type === 'noun') [de, pos] = noun(de, label === 'pl. noun')
  else if (type === 'verb') {
    pos = de.includes('•') ? 'verb.separable' : 'verb'
    de = de.replaceAll('•', '')
  } else if (type === 'adj') {
    pos = 'adj'
    if (label === 'adj./adv.') en = mixedMeanings.get(de) ?? en
  } else if (label === 'pred. adj./adv.' && de === 'anders') {
    en = 'different; differently'
  }
  return { type, row: [de, en, pos] }
}

function quote(value) {
  return /[",\r\n]/u.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value
}

const lines = (await readFile(input, 'utf8')).trimEnd().split(/\r?\n/)
if (lines.length !== 500) throw new Error('Expected 500 numbered entries')
const groups = new Map()
for (const [index, line] of lines.entries()) {
  const { type, row } = parse(line, index + 1)
  if (!groups.has(type)) groups.set(type, [])
  groups.get(type).push(row.map(quote).join(','))
}
await mkdir(output, { recursive: true })
for (const [type, rows] of groups) {
  const name = 'de-500-' + type + '.csv'
  await writeFile(join(output, name), ['de,en,pos', ...rows, ''].join('\n'))
  console.log(name, rows.length)
}
