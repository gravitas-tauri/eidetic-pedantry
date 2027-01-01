import { defineComponent, h } from 'vue'
import { useRoute } from 'vue-router'
import NoteAddPage from './NoteAddPage.vue'

export default defineComponent({
  setup() {
    const route = useRoute()
    return () => {
      const { fromDeck } = route.query
      const origin = typeof fromDeck === 'string' && fromDeck ? fromDeck : undefined
      // A different starting deck opens a fresh form. The page's guard protects the draft first.
      return h(NoteAddPage, { key: origin ?? '', origin })
    }
  },
})
