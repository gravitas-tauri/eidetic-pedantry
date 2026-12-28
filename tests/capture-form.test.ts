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
  const props = reactive({ pair: languageCode ? { targetLanguageCode: languageCode, baseLanguageCode: 'en' } : null, busy: false, error: null as string | null, saved: false })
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
    expect(view.onSubmit).toHaveBeenCalledWith({ targetText: 'Guten Tag', meaning: 'Good day', baseLanguageCode: 'en', targetLanguageCode: 'de', context: 'Greeting', source: 'Book', cardTypes: ['recognition', 'production'] })
  })

  it('uses and displays a fixed language and permits empty optional fields', async () => {
    const view = mount('fr')
    expect(view.container.textContent).toContain('Target text (French)')
    expect(view.container.querySelector('input[type=checkbox]')).toBeNull()
    expect(view.container.querySelectorAll('select')).toHaveLength(1)
    await view.fill('Target text', 'Bonjour')
    await view.fill('Meaning', 'Hello')
    view.submit()
    expect(view.onSubmit).toHaveBeenCalledWith({ targetText: 'Bonjour', meaning: 'Hello', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '', cardTypes: ['recognition', 'production'] })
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
    expect(view.onSubmit).toHaveBeenCalledWith({ targetText: ' Bonjour ', meaning: ' Hello ', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: 'Keep me', source: '', cardTypes: ['recognition', 'production'] })
  })

  it('preserves input on error, disables controls while busy, and clears text on a save transition', async () => {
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
    view.props.error = null
    view.props.saved = true
    await nextTick()
    expect(view.container.querySelector('[role="status"]')?.textContent).toContain('Saved')
    for (const name of ['Target text', 'Meaning', 'Context', 'Source']) expect(view.field(name).value).toBe('')
    expect(view.field('Target language').value).toBe('es')
    await view.fill('Target text', 'New entry')
    await nextTick()
    expect(view.field('Target text').value).toBe('New entry')
  })
})
it('focuses the missing or duplicate choice without clearing the draft', async () => {
  const view = mount()
  await view.fill('Meaning', 'le professeur')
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

it('expands supported grammar details and keeps explicit fields available to clear', async () => {
  const view = mount('de')
  expect(view.container.textContent).not.toContain('Gender')
  await view.fill('Part of speech', 'noun')
  await view.fill('Gender', 'm')
  expect(view.container.textContent).toContain('Grammatical number')
  await view.fill('Part of speech', 'verb')
  expect(view.field('Gender').value).toBe('m')
  expect(view.container.textContent).toContain('Reflexive')
  expect(view.container.textContent).toContain('Separable')
  await view.fill('Gender', '')
  expect(view.container.textContent).not.toContain('Gender')
})
