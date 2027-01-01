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
  const props = reactive({ pair: languageCode ? { targetLanguageCode: languageCode, baseLanguageCode: 'en' } : null, busy: false, error: null as string | null })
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
    expect([...view.field('Target language').querySelectorAll('option')].map((option) => option.value)).toEqual(['', 'en', 'fr', 'de', 'it', 'es'])
    expect(view.form.checkValidity()).toBe(false)
    view.submit()
    expect(view.onSubmit).not.toHaveBeenCalled()
    await view.fill('Deck name', 'Travel')
    await view.fill('Target language', 'de')
    await view.fill('Base language', 'en')
    await view.fill('Target text', 'Guten Tag')
    view.submit()
    expect(view.onSubmit).not.toHaveBeenCalled()
    await view.fill('Meaning', 'Good day')
    await view.fill('Context', 'Greeting')
    await view.fill('Source', 'Book')
    expect(view.form.checkValidity()).toBe(true)
    view.submit()
    expect(view.onSubmit).toHaveBeenCalledWith({ targetText: 'Guten Tag', meaning: 'Good day', baseLanguageCode: 'en', targetLanguageCode: 'de', context: 'Greeting', source: 'Book', cardTypes: ['recognition', 'production'] }, 'Travel')
  })

  it('uses and displays a fixed language and permits empty optional fields', async () => {
    const view = mount('fr')
    expect(view.container.textContent).toContain('Target text (French)')
    expect(view.container.querySelector('input[type=checkbox]')).toBeNull()
    expect(view.container.querySelectorAll('select')).toHaveLength(0)
    await view.fill('Target text', 'Bonjour')
    await view.fill('Meaning', 'Hello')
    view.submit()
    expect(view.onSubmit).toHaveBeenCalledWith({ targetText: 'Bonjour', meaning: 'Hello', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '', cardTypes: ['recognition', 'production'] }, '')
    view.props.pair!.targetLanguageCode = 'de'
    await nextTick()
    expect(view.container.textContent).toContain('Target text (German)')
  })

  it('identifies whitespace-only fields and allows correction without losing entries', async () => {
    const view = mount('fr')
    await view.fill('Target text', '  \n ')
    await view.fill('Meaning', ' \t ')
    await view.fill('Context', 'Keep me')
    view.submit()
    await nextTick()
    expect(view.onSubmit).not.toHaveBeenCalled()
    expect(view.container.textContent).toContain('Enter target text')
    expect(view.container.textContent).toContain('Enter a meaning')
    expect(view.field('Target text').getAttribute('aria-invalid')).toBe('true')
    expect(view.field('Meaning').getAttribute('aria-invalid')).toBe('true')
    await view.fill('Target text', ' Bonjour ')
    expect(view.container.textContent).not.toContain('Enter target text')
    view.submit()
    await nextTick()
    expect(view.onSubmit).not.toHaveBeenCalled()
    expect(view.container.textContent).toContain('Enter a meaning')
    await view.fill('Meaning', ' Hello ')
    view.submit()
    expect(view.onSubmit).toHaveBeenCalledWith({ targetText: ' Bonjour ', meaning: ' Hello ', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: 'Keep me', source: '', cardTypes: ['recognition', 'production'] }, '')
  })

  it('preserves input on error and disables controls while busy', async () => {
    const view = mount()
    await view.fill('Target language', 'es')
    await view.fill('Base language', 'en')
    await view.fill('Target text', 'Hola')
    await view.fill('Meaning', 'Hello')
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
    expect(view.field('Target text').value).toBe('Hola')
    expect(view.field('Meaning').value).toBe('Hello')
  })
})
it('focuses the missing or duplicate choice without clearing the draft', async () => {
  const view = mount()
  await view.fill('Meaning', 'le professeur')
  await view.fill('Deck name', '  ')
  view.submit()
  await nextTick()
  expect(document.activeElement).toBe(view.field('Deck name'))
  expect(view.field('Deck name').getAttribute('aria-invalid')).toBe('true')
  expect(view.container.textContent).toContain('Enter a deck name.')
  await view.fill('Deck name', 'Travel')
  expect(view.container.textContent).not.toContain('Enter a deck name.')
  view.submit()
  expect(document.activeElement).toBe(view.field('Target language'))
  await view.fill('Target language', 'de')
  view.submit()
  expect(document.activeElement).toBe(view.field('Base language'))
  await view.fill('Base language', 'de')
  view.submit()
  await nextTick()
  expect(view.container.textContent).toContain('Choose two different languages.')
  expect(view.field('Meaning').value).toBe('le professeur')
  expect(view.onSubmit).not.toHaveBeenCalled()
})

it('uses labels in the target text instead of editable hint controls', async () => {
  const view = mount('de')
  await view.fill('Target text', 'Haus (n.)')
  expect(view.container.querySelector('.grammar select')).toBeNull()
  expect(view.container.textContent).toContain('Grammar')
})
