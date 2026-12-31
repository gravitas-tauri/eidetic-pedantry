import { expect, test } from '@playwright/test'

for (const width of [390, 1024]) {
  test(`start from a deck and search the objective picker at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/eidetic-pedantry/tests/browser/index.html?recognition')
    await page.getByRole('link', { name: 'Select a deck' }).press('Enter')
    const start = page.getByRole('button', { name: /Start session · Default .*2 questions/ })
    await expect(start).toBeEnabled()
    await expect(start).toContainText('▶')
    await start.press('Enter')
    await expect(page.getByRole('button', { name: 'Reveal answer' })).toBeFocused()
    await page.getByRole('button', { name: 'End session' }).click()
    await expect(page.getByRole('button', { name: /Repeat previous/ })).toContainText('2 questions')
    await page.getByRole('link', { name: 'New learning objective' }).click()
    await page.getByRole('button', { name: /Source decks/ }).click()
    const search = page.getByRole('searchbox')
    await search.fill('absent')
    await expect(page.getByText('No matching decks.')).toBeVisible()
    await search.fill('def')
    await page.getByRole('checkbox', { name: /Default.*1 note/ }).check()
    await page.getByRole('button', { name: 'Done' }).click()
    await page.getByRole('button', { name: 'Preview questions' }).click()
    await expect(page.getByRole('dialog').locator('article')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: /Source decks/ })).toContainText('Default')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}
