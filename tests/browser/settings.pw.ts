import { expect, test } from '@playwright/test'

for (const width of [390, 1024]) {
  test(`Settings dialogs isolate drafts and restore focus at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 })
    await page.goto('/eidetic-pedantry/#/library')
    await page.getByRole('link', { name: 'Settings' }).click()
    const dialog = page.getByRole('dialog')
    await expect(page.locator('form')).toHaveCount(0)
    for (const name of ['Theme', 'Session defaults', 'Back up data', 'Restore backup', 'Purge local data']) {
      const row = page.getByRole('button', { name: new RegExp('^' + name) })
      await row.press('Enter')
      await expect(dialog).toHaveAccessibleName(name)
      await expect(dialog.getByRole('heading')).toBeFocused()
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      if (name === 'Theme') {
        await expect(dialog.getByText('Save', { exact: true })).toBeDisabled()
        await dialog.getByLabel('Theme').selectOption('dark')
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
        // Two activations before the first history traversal completes must close only once.
        await dialog.getByText('Cancel').evaluate((button: HTMLButtonElement) => {
          button.click()
          button.click()
        })
      } else await page.keyboard.press('Escape')
      await expect(row).toBeFocused()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    }
    await page.locator('[data-dialog=session-defaults]').click()
    await dialog.getByLabel('Session size').fill('15')
    await page.goBack()
    await expect(page.locator('[data-dialog=session-defaults]')).toBeFocused()
    await expect(page.locator('[data-dialog=session-defaults]')).toContainText('10 cards')
    await page.goBack()
    await expect(page).toHaveURL(/#\/library$/)
    await page.goto('/eidetic-pedantry/#/restore')
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(page).toHaveURL(/#\/data$/)
    await expect(page.locator('[data-dialog="restore"]')).toBeFocused()
  })
}

test('failed purge reloads saved preferences with no draft to lose', async ({ page }) => {
  await page.addInitScript(() => {
    indexedDB.deleteDatabase = () => { throw new Error('Simulated deletion failure') }
  })
  await page.goto('/eidetic-pedantry/#/data/settings')
  await expect(page).toHaveURL(/#\/data$/)
  const dialog = page.getByRole('dialog')
  const theme = page.locator('[data-dialog=theme]')
  const limits = page.locator('[data-dialog=session-defaults]')
  await theme.click()
  await dialog.getByLabel('Theme').selectOption('dark')
  await dialog.getByText('Save', { exact: true }).click()
  await expect(theme).toBeFocused()
  await limits.click()
  await dialog.getByLabel('Session size').fill('12')
  await dialog.getByLabel('Minimum new').fill('2')
  await dialog.getByText('Save', { exact: true }).click()
  await expect(limits).toBeFocused()
  await page.locator('[data-dialog=purge]').click()
  await dialog.getByRole('button', { name: 'Purge local data' }).click()
  await expect(dialog).toContainText('Nothing was removed')
  await dialog.getByText('Cancel').click()
  await expect(theme).toContainText('Dark')
  await expect(limits).toContainText('12 cards · Minimum new 2')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
