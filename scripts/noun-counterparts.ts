import { lexemeId, type LanguagePack, type Lexeme, type LexiconBuilder, type Conversion } from '../src/core/lexicon'
import { nounEvidence } from '../src/core/grammar/nounEvidence'

interface Candidate {
  word: Lexeme
  unmapped: string[]
  alternatives: Set<string>
  references: Set<string>
  status: 'published' | 'agent' | 'needs-counterpart'
}

/** Resolve relationships after streaming. Neither source order nor spelling similarity is evidence. */
export class NounCounterparts {
  private readonly candidates = new Map<string, Candidate[]>()
  private readonly pack: LanguagePack

  constructor(pack: LanguagePack) {
    this.pack = pack
  }

  /** Return true only when the initial skip decision must wait for resolution. */
  collect(record: unknown, result: Conversion): boolean {
    const dependent = result.kind === 'skipped' && result.reason === 'inflected-form'
    if (!dependent && !(result.kind === 'kept' && result.lexeme.pos === 'noun')) return false
    const evidence = nounEvidence(record, this.pack.code)
    if (!evidence) return false
    if (dependent && !evidence.references.size && !evidence.agent) return false
    const converted = dependent ? this.pack.fromWiktextract(record, 'noun-candidate') : result
    if (converted.kind !== 'kept') return false
    const word = converted.lexeme
    if (dependent && (!word.forms.pl?.length || word.tags.includes('plural-only'))) return false
    const alternatives = evidence.alternatives.get(word.gender === 'm' ? 'feminine' : 'masculine') ?? new Set<string>()
    if (word.gender !== 'm' && word.gender !== 'f') return false
    if (!alternatives.size && !evidence.references.size && !evidence.agent) return false
    const entry: Candidate = {
      word, unmapped: converted.unmapped, alternatives, references: evidence.references,
      status: !dependent ? 'published' : evidence.agent ? 'agent' : 'needs-counterpart',
    }
    if (!this.candidates.has(word.id)) this.candidates.set(word.id, [])
    this.candidates.get(word.id)!.push(entry)
    return dependent
  }

  resolve(builder: LexiconBuilder, skip: () => void, countUnmapped: (values: string[]) => void, log: (line: string) => void) {
    const links = new Map<Candidate, Set<string>>()
    const connect = (a: Candidate, b: Candidate) => {
      if (!links.has(a)) links.set(a, new Set())
      links.get(a)!.add(b.word.id)
    }
    const unresolved = new Set<string>()
    for (const entries of this.candidates.values()) {
      for (const entry of entries) {
        const { word } = entry
        for (const name of entry.alternatives) {
          const id = lexemeId(this.pack.code, name, 'noun', word.gender === 'm' ? 'f' : 'm')
          const matches = this.candidates.get(id)?.filter(other =>
            other.alternatives.has(word.lemma) || other.references.has(word.lemma))
          if (!matches?.length) unresolved.add(word.lemma + ' → ' + name)
          for (const other of matches ?? []) {
            connect(entry, other)
            connect(other, entry)
          }
        }
      }
    }
    for (const entries of this.candidates.values()) {
      for (const entry of entries) {
        const ids = links.get(entry)
        if (entry.status === 'needs-counterpart' && !ids) { skip(); continue }
        if (entry.status !== 'published') {
          builder.add(entry.word)
          countUnmapped(entry.unmapped)
        }
        if (ids) builder.addCounterparts(entry.word.id, ids)
      }
    }
    if (unresolved.size) log(`Unresolved noun alternatives: ${unresolved.size}. Examples: ${[...unresolved].sort().slice(0, 5).join(', ')}`)
  }
}
