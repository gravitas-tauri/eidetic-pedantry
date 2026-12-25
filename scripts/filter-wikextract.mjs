import console from 'node:console'
import { createReadStream, createWriteStream } from 'node:fs'
import { readdir, rename, rm } from 'node:fs/promises'
import process from 'node:process'
import { pipeline } from 'node:stream/promises'
import { parseArgs } from 'node:util'
import { createGunzip, createGzip } from 'node:zlib'

const { values: { language } } = parseArgs({ options: { language: { type: 'string' } } })
if (!language || !/^[a-z][a-z0-9-]*$/.test(language)) {
  throw new Error('Usage: npm run filter-wikextract -- --language fr')
}

const source = (await readdir('data-src'))
  .filter(name => /^raw-wiktextract-data-\d{4}-\d{2}-\d{2}\.jsonl\.gz$/.test(name))
  .sort().at(-1)
if (!source) throw new Error('No dated raw Wiktextract dump found in data-src')

const output = 'data-src/' + source.replace('raw-wiktextract', language + '-wikextract')
const temporary = output + '.' + process.pid + '.part'
const candidate = new RegExp('"lang_code"\\s*:\\s*"' + language + '"')
let count = 0

// Nested translations can mention the language of a different headword.
function matches(line) {
  return candidate.test(line) && JSON.parse(line)?.lang_code === language
}

async function* matchingRecords(input) {
  let pending = ''
  for await (const chunk of input) {
    const lines = (pending + chunk).split('\n')
    pending = lines.pop()
    for (const line of lines) {
      if (matches(line)) {
        count++
        yield line + '\n'
      }
    }
  }
  if (matches(pending)) {
    count++
    yield pending + '\n'
  }
  if (!count) throw new Error('No records found for ' + language)
}

console.log('Reading data-src/' + source)
try {
  await pipeline(createReadStream('data-src/' + source), createGunzip().setEncoding('utf8'),
    matchingRecords, createGzip({ level: 1 }), createWriteStream(temporary))
  await rename(temporary, output)
  console.log(count + ' records written to ' + output)
} finally {
  await rm(temporary, { force: true })
}
