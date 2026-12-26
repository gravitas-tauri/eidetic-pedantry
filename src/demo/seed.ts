import type { Services } from '../app/providers'
import { loggedFilters } from '../infra/storage/sessionFilters'
import { demoData } from './data'

export async function seedDemo(services: Services) {
  const { events, filters, last, lexemes } = demoData(new Date())
  await services.storage.appendEvents(events)
  if (!services.linking) throw new Error('Demo lexicon store is unavailable')
  for (const lexeme of lexemes) await services.linking.store.saveLexeme(lexeme)
  const result = await loggedFilters(() => services).update(() => ({ saved: filters, last }))
  if (result.repeatProblem) throw new Error(`Could not initialise demo selection: ${result.repeatProblem}`)
}