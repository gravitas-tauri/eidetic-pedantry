// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import ConfirmDialog from '../src/shared/ui/ConfirmDialog.vue'

let cleanup = () => {}
afterEach(() => cleanup())
const flush = async () => { for (let i = 0; i < 3; i++) await nextTick() }

async function mount(busy = false) {
  const open = ref(false)
  const events: string[] = []
  const opener = document.createElement('button')
  document.body.append(opener)
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp({
    render: () => h(ConfirmDialog, {
      open: open.value, title: 'Delete note?', confirmLabel: 'Delete note', busy,
      onConfirm: () => events.push('confirm'),
      onCancel: () => { events.push('cancel'); open.value = false },
    }, () => h('p', 'Body')),
  })
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove(); opener.remove() }
  opener.focus()
  open.value = true
  await flush()
  return { dialog: container.querySelector('dialog')!, open, events, opener }
}

it('opens labelled by its title with focus on Cancel (scenario 5)', async () => {
  const { dialog } = await mount()
  expect(dialog.open).toBe(true)
  expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent?.trim()).toBe('Delete note?')
  expect(document.activeElement?.textContent?.trim()).toBe('Cancel')
})

it('cancels on selecting outside and returns focus to the opener (scenario 11)', async () => {
  const { dialog, events, opener } = await mount()
  dialog.querySelector('p')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  expect(events).toEqual([])
  dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await flush()
  expect(events).toEqual(['cancel'])
  expect(dialog.open).toBe(false)
  expect(document.activeElement).toBe(opener)
})

it('leaves focus to the parent when the opener has been disabled', async () => {
  const { dialog, open, opener } = await mount()
  opener.disabled = true
  open.value = false
  await flush()
  expect(dialog.open).toBe(false)
  expect(document.activeElement).not.toBe(opener)
})

it('ignores Escape, Cancel and selecting outside while busy', async () => {
  const { dialog, events } = await mount(true)
  dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
  dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await flush()
  expect(events).toEqual([])
  expect(dialog.open).toBe(true)
  expect([...dialog.querySelectorAll('button')].map(button => button.disabled)).toEqual([true, true])
  expect(dialog.textContent).toContain('Working…')
})
