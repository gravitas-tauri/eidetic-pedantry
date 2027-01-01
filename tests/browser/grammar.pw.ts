import { expect, test } from '@playwright/test'

for (const width of [390, 1024]) {
  test(`checks imported words on reconnect at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ colorScheme: width === 390 ? 'dark' : 'light' })
    await page.goto('/eidetic-pedantry/#/data/import')
    const file = page.locator('input[type=file]')
    await expect(file).toBeAttached()
    await context.setOffline(true)
    await file.setInputFiles({
      name: 'grammar.csv', mimeType: 'text/csv', buffer: Buffer.from('fr,de\nla maison,das Haus\nle maison,house'),
    })
    await expect(page.getByText('Words will be checked when you reconnect.')).toBeVisible()
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await context.setOffline(false)
    await expect(page.getByText(/1 will be linked/)).toContainText('1 needs confirmation')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await expect(page.getByRole('button', { name: 'Import 2 notes' })).toBeDisabled()
    await page.getByLabel('Deck name').fill('Travel')
    await page.getByRole('button', { name: 'Import 2 notes' }).press('Enter')
    await expect(page.getByText('2 notes added, 1 linked.')).toBeVisible()
  })
}
