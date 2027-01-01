import { expect, test } from '@playwright/test'

test('follows an edited Add note address and protects the draft', async ({ page }) => {
  const add = (id: string) => `#/library/add?fromDeck=${id}`
  const open = (hash: string) => page.evaluate(value => { location.hash = value }, hash)
  const deck = page.getByRole('combobox', { name: 'Deck', exact: true })
  const ids: string[] = []
  for (const name of ['Travel', 'Work']) {
    await page.goto('/eidetic-pedantry/#/library/decks')
    await page.getByRole('button', { name: 'New deck', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name').fill(name)
    await dialog.getByLabel('Target language').selectOption('de')
    await dialog.getByLabel('Base language').selectOption('fr')
    await dialog.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.locator('h1')).toHaveText(name)
    ids.push(page.url().split('/').pop()!)
  }
  const [travel, work] = ids as [string, string]

  await open(add('missing'))
  await expect(page.getByText('This deck is unavailable.')).toBeVisible()
  await open(add(travel))
  await expect(deck).toHaveValue(travel)
  await open(add(work))
  await expect(deck).toHaveValue(work)
  await expect(page.locator('h1')).toBeFocused()

  const text = page.getByLabel('Target text (German)')
  await text.fill('Zug')
  page.once('dialog', dialog => dialog.dismiss())
  await open(add(travel))
  await expect(page).toHaveURL(url => url.hash === add(work))
  await expect(text).toHaveValue('Zug')
  await expect(deck).toHaveValue(work)

  page.once('dialog', dialog => dialog.accept())
  await open(add(travel))
  await expect(deck).toHaveValue(travel)
  await expect(text).toHaveValue('')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page).toHaveURL(url => url.hash === `#/library/decks/${travel}`)
})
