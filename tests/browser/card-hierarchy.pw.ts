import { expect, test } from '@playwright/test'

for (const width of [390, 1280]) {
  for (const kind of ['recognition', 'production', 'conjugation'] as const) {
    test(`${kind} hierarchy at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(`/eidetic-pedantry/tests/browser/index.html?${kind}`)
      await page.getByRole('button', { name: 'New learning objective' }).click()
      if (kind === 'conjugation') {
        await page.getByRole('button', { name: 'Recognition' }).click()
        await page.getByRole('button', { name: 'Production' }).click()
        await page.getByRole('button', { name: 'Conjugation', exact: true }).click()
      }
      await page.getByRole('button', { name: 'Start session', exact: true }).click()
      const prompt = page.locator('.flashcard .prompt')
      const answer = page.locator('.flashcard .answer')
      await expect(prompt).toHaveText(kind === 'recognition' ? 'Zug' : kind === 'production' ? 'train' : 'testerxyz')
      if (kind === 'conjugation') await expect(page.locator('.cue')).toContainText('je')
      const before = await page.evaluate(() => (window as unknown as { readStudyEvents: () => Promise<unknown> }).readStudyEvents())
      await page.getByRole('button', { name: 'Reveal answer' }).click()
      await expect(answer).toHaveText(kind === 'recognition' ? 'train' : kind === 'production' ? 'Zug' : 'testexyz')
      await expect(answer).toBeFocused()
      const layout = await page.locator('.face').evaluate(face => {
        const answer = face.querySelector<HTMLElement>('.answer')!
        const prompt = face.querySelector<HTMLElement>('.prompt')!
        const cue = face.querySelector<HTMLElement>('.cue')
        return { answerY: answer.getBoundingClientRect().top, promptY: prompt.getBoundingClientRect().top,
          answerSize: parseFloat(getComputedStyle(answer).fontSize), promptSize: parseFloat(getComputedStyle(prompt).fontSize),
          cueY: cue?.getBoundingClientRect().top, cueSize: cue && parseFloat(getComputedStyle(cue).fontSize) }
      })
      expect(layout.answerY).toBeLessThan(layout.promptY)
      expect(layout.answerSize).toBe(layout.promptSize)
      if (kind === 'conjugation') {
        expect(layout.cueY!).toBeGreaterThan(layout.promptY)
        expect(layout.cueSize!).toBeLessThan(layout.promptSize)
      }
      expect(await page.evaluate(() => (window as unknown as { readStudyEvents: () => Promise<unknown> }).readStudyEvents())).toEqual(before)
    })
  }
}