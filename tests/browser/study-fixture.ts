import { createMemoryHistory, createRouter } from 'vue-router'
import { routes } from '../../src/app/router'
import { createApp, shallowRef } from 'vue'
import StartSession from '../../src/app/StartSession.vue'
import { createServices, servicesKey } from '../../src/app/providers'
import { makeDeckEvent, makeLexeme, makeNoteEvents } from '../fixtures'
import '../../src/shared/ui/tokens.css'
import '../../src/shared/ui/base.css'

const review = new URLSearchParams(location.search).has('review')
const gender = new URLSearchParams(location.search).has('gender')
const recognition = new URLSearchParams(location.search).has('recognition')
const conjugation = new URLSearchParams(location.search).has('conjugation')
const services = await createServices()
const { storage } = services
const timestamp = '2026-01-02T00:00:00.000Z'
const lemma = review ? 'Zug' : 'Donaudampfschifffahrtsgesellschaft '.repeat(8).trim()
const lexeme = makeLexeme({ id: 'de:long:noun:m', lemma, gender: 'm', forms: { pl: [`${lemma}en`] } })
const verb = makeLexeme({ id: 'fr:testerxyz:verb', lemma: 'testerxyz', pos: 'verb', forms: { 'ind.pres.1.sg': ['testexyz'] } })

await storage.appendEvents([
  makeDeckEvent({ targetLanguageCode: conjugation ? 'fr' : 'de' }),
  ...makeNoteEvents({ note: { targetText: gender ? lemma : conjugation ? 'testerxyz' : 'Zug', meaning: 'train', ...(review ? { grammar: { gender: 'f' as const } } : {}) }, card: { type: recognition ? 'recognition' : 'production' } }),
  // Keep the vocabulary layout fixture unlinked even when the published lexicon contains Zug.
  ...(!gender && !review && !conjugation ? [
    { id: 'keep-unlinked', type: 'noteUnlinked' as const, schemaVersion: 1 as const, noteId: 'n', timestamp },
  ] : []),
  ...(gender || review ? [
    { id: '5', type: 'noteLinked' as const, schemaVersion: 1 as const, noteId: 'n', lexemeId: lexeme.id, timestamp, side: 'target' as const, via: 'import' as const },
    { id: '6', type: 'cardAdded' as const, schemaVersion: 2 as const, timestamp, reportedAt: timestamp, parentIds: [],
      card: { id: 'article', noteId: 'n', schemaVersion: 2 as const, type: 'article' as const,
        form: { lexemeId: lexeme.id, features: 'def.nom.sg', prompt: `${lemma} · Nominativ Singular · Artikel`, answers: ['der'] } } },
  ] : []),
  ...(conjugation ? [
    { id: '7', type: 'noteLinked' as const, schemaVersion: 1 as const, noteId: 'n', lexemeId: verb.id, timestamp, side: 'target' as const, via: 'import' as const },
    { id: '8', type: 'cardAdded' as const, schemaVersion: 2 as const, timestamp, reportedAt: timestamp, parentIds: [],
      card: { id: 'conjugation', noteId: 'n', schemaVersion: 2 as const, type: 'conjugation' as const,
        form: { lexemeId: verb.id, features: 'ind.pres.1.sg', prompt: 'testerxyz · je', answers: ['testexyz'] } } },
  ] : []),
])
if (gender || review) await services.linking!.store.saveLexeme({ lexeme, version: '2026-01-01', inLexicon: true })
if (conjugation) await services.linking!.store.saveLexeme({ lexeme: verb, version: '2026-01-01', inLexicon: true })

Object.assign(window, { readStudyEvents: () => storage.readEvents() })
const app = createApp(StartSession).use(createRouter({ history: createMemoryHistory(), routes }))
app.provide(servicesKey, shallowRef(services))
app.mount('#app')