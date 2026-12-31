// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import type { VNode } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import AppDialog from '../src/shared/ui/AppDialog.vue'
import ListRow from '../src/shared/ui/ListRow.vue'
import TogglePills from '../src/shared/ui/TogglePills.vue'

let cleanup = () => {}
afterEach(() => cleanup())
const flush = async () => { for (let i = 0; i < 3; i++) await nextTick() }

function mount(render: () => VNode) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }, { path: '/decks', name: 'decks', component: {} }] })
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp({ render }).use(router)
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  return { container, router }
}

describe('list row', () => {
  it('links to a page with its title and detail as the name and a decorative cue', async () => {
    const { container, router } = mount(() => h(ListRow, { title: 'Select a deck', detail: '3 decks', cue: 'page', to: { name: 'decks' } }))
    const link = container.querySelector('a')!
    expect(link.getAttribute('href')).toBe('/decks')
    expect(link.hasAttribute('aria-label')).toBe(false)
    const cue = link.querySelector('[aria-hidden="true"]')!
    expect(cue.textContent).toBe('›')
    cue.remove()
    expect(link.textContent?.trim()).toBe('Select a deck 3 decks')
    link.click()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('decks'))
  })

  it.each([
    ['start', '▶\uFE0E', 'Start session · French travel · 12 questions', null],
    ['choose', 'Choose', 'Choose word · French travel · 12 questions', null],
    ['dialog', '…', null, 'dialog'],
  ] as const)('is a button that explains the %s action', (cue, text, label, popup) => {
    const click = vi.fn()
    const { container } = mount(() => h(ListRow, { title: 'French travel', detail: '12 questions', cue, onClick: click }))
    const button = container.querySelector('button')!
    expect(button.type).toBe('button')
    expect(button.querySelector('[aria-hidden="true"]')?.textContent).toBe(text)
    expect(button.getAttribute('aria-label')).toBe(label)
    expect(button.getAttribute('aria-haspopup')).toBe(popup)
    button.click()
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('does nothing while disabled', () => {
    const click = vi.fn()
    const { container } = mount(() => h(ListRow, { title: 'Empty deck', cue: 'start', disabled: true, onClick: click }))
    container.querySelector('button')!.click()
    expect(click).not.toHaveBeenCalled()
    expect(container.querySelector('button')!.getAttribute('aria-label')).toBe('Start session · Empty deck')
  })
})

describe('toggle pills', () => {
  it('groups the choices, marks the selected ones and reports the toggled value', async () => {
    const selected = ref(['noun'])
    const toggled: string[] = []
    const { container } = mount(() => h(TogglePills, {
      label: 'Word types', items: [{ value: 'noun', label: 'Nouns' }, { value: 'verb', label: 'Verbs' }],
      selected: selected.value, onToggle: (value: string) => { toggled.push(value); selected.value = [value] },
    }))
    expect(container.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Word types')
    const pills = [...container.querySelectorAll('button')]
    expect(pills.map(pill => [pill.textContent?.trim(), pill.getAttribute('aria-pressed')])).toEqual([['Nouns', 'true'], ['Verbs', 'false']])
    pills[1]!.focus()
    pills[1]!.click()
    await flush()
    expect(toggled).toEqual(['verb'])
    expect(pills.map(pill => pill.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
    expect(document.activeElement).toBe(pills[1])
  })
})

describe('general dialog', () => {
  async function open(body: () => VNode[], busy = false) {
    const shown = ref(false)
    const cancel = vi.fn(() => { shown.value = false })
    const { container } = mount(() => h('div', [
      h('button', { id: 'opener' }, 'Open'),
      h(AppDialog, { open: shown.value, title: 'Add notes', busy, onCancel: cancel }, body),
    ]))
    const opener = container.querySelector<HTMLButtonElement>('#opener')!
    opener.focus()
    shown.value = true
    await flush()
    return { dialog: container.querySelector('dialog')!, opener, cancel }
  }

  it('starts on the marked control and returns to the opener on Escape', async () => {
    const { dialog, opener, cancel } = await open(() => [h('button', 'First'), h('input', { 'data-initial-focus': '' })])
    expect(document.activeElement).toBe(dialog.querySelector('input'))
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flush()
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(dialog.open).toBe(false)
    expect(document.activeElement).toBe(opener)
  })

  it('starts on its title when no control is marked', async () => {
    const { dialog } = await open(() => [h('button', 'First')])
    expect(document.activeElement).toBe(dialog.querySelector('h2'))
    expect(document.activeElement?.textContent?.trim()).toBe('Add notes')
  })

  it('stays open while busy', async () => {
    const { dialog, cancel } = await open(() => [h('p', 'Saving')], true)
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flush()
    expect(cancel).not.toHaveBeenCalled()
    expect(dialog.open).toBe(true)
  })
})
