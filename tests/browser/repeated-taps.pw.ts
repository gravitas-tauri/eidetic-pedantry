import { expect, test } from '@playwright/test'

for (const gender of [false, true]) {
  test(`repeated coordinates do not grade ${gender ? 'a long gender prompt' : 'a note prompt'}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/eidetic-pedantry/tests/browser/index.html${gender ? '?gender' : ''}`)
    await page.getByRole('button', { name: 'New learning objective' }).click()
    if (gender) {
      await page.getByRole('button', { name: 'Recognition' }).click()
      await page.getByRole('button', { name: 'Gender', exact: true }).click()
      await page.getByRole('button', { name: 'Production' }).click()
    }
    await page.getByRole('button', { name: 'Start session', exact: true }).click()
    const reveal = page.getByRole('button', { name: 'Reveal answer' })
    await expect(reveal).toBeVisible()
    if (gender) await expect(page.locator('.prompt')).toContainText('Donaudampfschifffahrtsgesellschaft')
    const before = await page.evaluate(() => (window as unknown as { readStudyEvents: () => Promise<unknown> }).readStudyEvents())
    await reveal.scrollIntoViewIfNeeded()
    const box = await reveal.boundingBox()
    if (!box) throw new Error('Reveal button has no layout')
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.click(x, y)
    await expect(page.locator('.answer')).toBeVisible()
    await page.mouse.click(x, y)
    await expect(page.locator('[data-grade="good"]')).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { readStudyEvents: () => Promise<unknown> }).readStudyEvents())).toEqual(before)
  })
}