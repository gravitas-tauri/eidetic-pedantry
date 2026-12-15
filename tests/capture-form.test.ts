// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive } from 'vue'
import CaptureForm from '../src/modules/capture/CaptureForm.vue'

let cleanup: (() => void) | undefined
afterEach(() => {
  cleanup?.()
  cleanup = undefined
})

function mount(languageCode: string | null = null) {
  const props = reactive({ languageCode, busy: false, error: null as string | null, saved: false })
  const onSubmit = vi.fn()
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp({ render: () => h(CaptureForm, { ...props, onSubmit }) })
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  const form = container.querySelector('form')!
  function field(name: string) {
    const label = [...container.querySelectorAll('label')].find((item) => item.textContent?.trim().startsWith(name))!
    return label.querySelector('input, textarea, select') as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  }
  async function fill(name: string, value: string) {
    const input = field(name)
    input.value = value
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
    await nextTick()
  }
  function submit() { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) }
  return { props, container, form, field, fill, submit, onSubmit }
}

describe('capture form', () => {
  it('requires a language and both sides before emitting the entered values', async () => {
    const view = mount()
    expect([...view.field('Language').querySelectorAll('option')].map((option) => option.value)).toEqual(['', 'fr', 'de', 'es', 'it'])
    expect(view.form.checkValidity()).toBe(false)
    view.submit()
    expect(view.onSubmit).not.toHaveBeenCalled()
    await view.fill('Language', 'de')
    await view.fill('Front', 'Guten Tag')
    view.submit()
    expect(view.onSubmit).not.toHaveBeenCalled()
    await view.fill('Back', 'Good day')
    await view.fill('Context', 'Greeting')
    await view.fill('Source', 'Book')
    expect(view.form.checkValidity()).toBe(true)
    view.submit()
    expect(view.onSubmit).toHaveBeenCalledWith({ front: 'Guten Tag', back: 'Good day', languageCode: 'de', context: 'Greeting', source: 'Book' })
  })

  it('uses and displays a fixed language and permits empty optional fields', async () => {
    const view = mount('fr')
    expect(view.container.textContent).toContain('Language: French')
    expect(view.container.querySelector('select')).toBeNull()
    await view.fill('Front', 'Bonjour')
    await view.fill('Back', 'Hello')
    view.submit()
    expect(view.onSubmit).toHaveBeenCalledWith({ front: 'Bonjour', back: 'Hello', languageCode: 'fr', context: '', source: '' })
    view.props.languageCode = 'other'
    await nextTick()
    expect(view.container.textContent).toContain('Language: other')
  })

  it('identifies whitespace-only fields and allows correction without losing entries', async () => {
    const view = mount('fr')
    await view.fill('Front', '  \n ')
    await view.fill('Back', ' \t ')
    await view.fill('Context', 'Keep me')
    view.submit()
    await nextTick()
    expect(view.onSubmit).not.toHaveBeenCalled()
    expect(view.container.textContent).toContain('Enter text for the front')
    expect(view.container.textContent).toContain('Enter text for the back')
    expect(view.field('Front').getAttribute('aria-invalid')).toBe('true')
    expect(view.field('Back').getAttribute('aria-invalid')).toBe('true')
    await view.fill('Front', ' Bonjour ')
    expect(view.container.textContent).not.toContain('Enter text for the front')
    view.submit()
    await nextTick()
    expect(view.onSubmit).not.toHaveBeenCalled()
    expect(view.container.textContent).toContain('Enter text for the back')
    await view.fill('Back', ' Hello ')
    view.submit()
    expect(view.onSubmit).toHaveBeenCalledWith({ front: ' Bonjour ', back: ' Hello ', languageCode: 'fr', context: 'Keep me', source: '' })
  })

  it('preserves input on error, disables controls while busy, and clears text on a save transition', async () => {
    const view = mount()
    await view.fill('Language', 'es')
    await view.fill('Front', 'Hola')
    await view.fill('Back', 'Hello')
    await view.fill('Context', 'Greeting')
    await view.fill('Source', 'Conversation')
    view.props.busy = true
    await nextTick()
    expect(view.container.querySelector('fieldset')?.disabled).toBe(true)
    expect(view.container.querySelector('[role="status"]')?.textContent).toContain('Saving')
    view.submit()
    expect(view.onSubmit).not.toHaveBeenCalled()
    view.props.busy = false
    view.props.error = 'Could not save'
    await nextTick()
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe('Could not save')
    expect(view.field('Front').value).toBe('Hola')
    expect(view.field('Back').value).toBe('Hello')
    view.props.error = null
    view.props.saved = true
    await nextTick()
    expect(view.container.querySelector('[role="status"]')?.textContent).toContain('Saved')
    for (const name of ['Front', 'Back', 'Context', 'Source']) expect(view.field(name).value).toBe('')
    expect(view.field('Language').value).toBe('es')
    await view.fill('Front', 'New entry')
    await nextTick()
    expect(view.field('Front').value).toBe('New entry')
  })
})