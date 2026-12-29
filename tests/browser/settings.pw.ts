import { expect, test } from '@playwright/test'

for (const width of [390, 1024]) {
  test(`Settings dialogs preserve drafts and restore focus at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 })
    await page.goto('/eidetic-pedantry/#/data/settings')
    await expect(page).toHaveURL(/#\/data$/)
    const theme = page.getByLabel('Theme')
    const save = page.getByRole('button', { name: 'Save settings' })
    await expect(save).toBeDisabled()
    await theme.selectOption('dark')
    await expect(save).toBeEnabled()
    const dialog = page.getByRole('dialog')
    for (const name of ['Back up data', 'Restore backup', 'Purge local data']) {
      const row = page.getByRole('button', { name: new RegExp('^' + name) })
      await row.focus()
      await page.keyboard.press('Enter')
      await expect(dialog).toHaveAccessibleName(name)
      await expect(dialog.getByRole('heading')).toBeFocused()
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await page.keyboard.press('Escape')
      await expect(row).toBeFocused()
      await expect(theme).toHaveValue('dark')
    }
    await theme.selectOption('light')
    await expect(save).toBeDisabled()
    await page.goto('/eidetic-pedantry/#/restore')
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(page).toHaveURL(/#\/data$/)
    await expect(page.locator('[data-dialog="restore"]')).toBeFocused()
  })
}
