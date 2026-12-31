import { expect, test } from '@playwright/test'

for (const width of [390, 1024]) {
  test(`Settings dialogs isolate drafts and restore focus at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 })
    await page.goto('/eidetic-pedantry/#/library')
    await page.getByRole('link', { name: 'Settings' }).click()
    const dialog = page.getByRole('dialog')
    await expect(page.locator('form')).toHaveCount(0)
    for (const [name, description] of [
      ['Theme', 'Light'],
      ['Session defaults', '10 cards · Minimum new 5'],
      ['Back up data', 'Save your notes, history and settings to a file.'],
      ['Restore backup', 'Merge a backup with your existing data.'],
      ['Purge local data', 'Delete all study data and settings on this device.'],
    ] as const) {
      const row = page.getByRole('button', { name, exact: true })
      await expect(row).toHaveAccessibleDescription(description)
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

for (const [destination, path] of [['Study', '/'], ['Import notes', '/data/import']] as const) {
  test(`Back from ${destination} after purge returns to Settings`, async ({ page }) => {
    await page.goto('/eidetic-pedantry/#/data')
    await page.locator('[data-dialog=purge]').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Purge local data' }).click()
    await dialog.getByRole('link', { name: destination }).click()
    await expect(page).toHaveURL(`/eidetic-pedantry/#${path}`)
    await page.goBack()
    await expect(page).toHaveURL(/#\/data$/)
    await expect(dialog).toHaveCount(0)
  })
}

test('Back from Library after restore returns to Settings', async ({ page }) => {
  await page.goto('/eidetic-pedantry/#/data')
  const dialog = page.getByRole('dialog')
  await page.locator('[data-dialog=theme]').click()
  await dialog.getByLabel('Theme').selectOption('dark')
  await dialog.getByText('Save', { exact: true }).click()
  await page.locator('[data-dialog=backup]').click()
  const download = page.waitForEvent('download')
  await dialog.getByText('Save backup').click()
  const file = await (await download).path()
  await dialog.getByText('Close').click()
  await page.locator('[data-dialog=purge]').click()
  await dialog.getByRole('button', { name: 'Purge local data' }).click()
  await dialog.getByRole('link', { name: 'Restore backup' }).click()
  await dialog.locator('input[type=file]').setInputFiles(file)
  await dialog.getByRole('button', { name: /^Restore \d/ }).click()
  await dialog.getByRole('link', { name: 'Library' }).click()
  await expect(page).toHaveURL(/#\/library$/)
  await page.goBack()
  await expect(page).toHaveURL(/#\/data$/)
  await expect(dialog).toHaveCount(0)
})

test('failed preference reload leaves data tools available without an extra history entry', async ({ page, context }) => {
  await page.goto('/eidetic-pedantry/#/library')
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.locator('[data-dialog=theme]').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Theme').selectOption('dark')

  const other = await context.newPage()
  await other.goto('/eidetic-pedantry/#/data/theme')
  await other.getByRole('dialog').getByLabel('Theme').selectOption('dark')
  await other.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(other).toHaveURL(/#\/data$/)
  await other.close()

  await dialog.getByText('Save', { exact: true }).click()
  await expect(dialog).toContainText('Settings changed in another window')
  await page.evaluate(() => {
    const get = IDBObjectStore.prototype.get
    IDBObjectStore.prototype.get = function (key) {
      if (this.name === 'settings' && key === 'current') {
        IDBObjectStore.prototype.get = get
        throw new Error('Simulated settings read failure')
      }
      return get.call(this, key)
    }
  })
  await dialog.getByText('Reload settings').click()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused()
  await expect(page).toHaveURL(/#\/data$/)
  await page.locator('[data-dialog=backup]').click()
  await dialog.getByText('Close').click()
  await expect(page).toHaveURL(/#\/data$/)
  await page.goBack()
  await expect(page).toHaveURL(/#\/library$/)
})
