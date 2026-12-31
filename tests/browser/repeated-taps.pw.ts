import { expect, test } from '@playwright/test'

for (const gender of [false, true]) {
  test(`repeated coordinates do not grade ${gender ? 'a long gender prompt' : 'a note prompt'}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/eidetic-pedantry/tests/browser/index.html${gender ? '?gender' : ''}`)
    await page.getByRole('link', { name: 'New learning objective' }).click()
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
    await page.locator('.flashcard').evaluate(element => element.scrollIntoView({ block: 'end' }))
    const box = await reveal.boundingBox()
    if (!box) throw new Error('Reveal button has no layout')
    const x = box.x + box.width * 0.6
    const y = box.y + box.height - 15
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.classList.contains('reveal-card'), { x, y })).toBe(true)
    await page.mouse.click(x, y)
    await expect(page.locator('.answer')).toBeVisible()
    expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.flashcard'), { x, y })).toBe(true)
    await page.mouse.click(x, y)
    await expect(reveal).toBeFocused()
    await expect(page.locator('.answer')).toHaveCount(0)
    await expect(page.locator('[data-grade="good"]')).toBeDisabled()
    expect(await page.evaluate(() => (window as unknown as { readStudyEvents: () => Promise<unknown> }).readStudyEvents())).toEqual(before)
  })
}
for (const width of [390, 1024]) {
  test(`reserves grammar review space through keyboard flips at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/eidetic-pedantry/tests/browser/index.html?review')
    await page.getByRole('link', { name: 'New learning objective' }).click()
    await page.getByRole('button', { name: 'Start session', exact: true }).click()
    const reveal = page.getByRole('button', { name: 'Reveal answer' })
    const review = page.locator('.review-action')
    await expect(reveal).toBeFocused()
    await expect(review).toBeHidden()
    const bounds = () => review.evaluate(element => element.getBoundingClientRect().toJSON())
    const reserved = await bounds()
    await page.keyboard.press('Enter')
    await expect(review).toBeVisible()
    expect(await bounds()).toEqual(reserved)
    await page.keyboard.press('Space')
    await expect(reveal).toBeFocused()
    await page.mouse.dblclick(reserved.x + reserved.width / 2, reserved.y + reserved.height / 2)
    await expect(reveal).toBeVisible()
    await reveal.click()
    await page.keyboard.down('Enter')
    await expect(reveal).toBeFocused()
    await page.keyboard.down('Enter')
    await page.keyboard.up('Enter')
    await expect(reveal).toBeFocused({ timeout: 1000 })
    await reveal.click()
    await review.click()
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible()
  })
}
