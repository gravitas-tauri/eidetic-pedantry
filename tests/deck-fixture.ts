import type { Event } from '../src/core/events'

export const initialDeck: Event = {
  id: '0-deck', timestamp: '2020-01-01T00:00:00.000Z', schemaVersion: 1, type: 'deckChanged',
  deck: { id: 'default', schemaVersion: 2, name: 'Default', targetLanguageCode: 'fr', baseLanguageCode: 'en' },
}
