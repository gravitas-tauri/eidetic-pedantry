import { expect, test, type Page } from '@playwright/test'

type LockModule = typeof import('../../src/infra/storage/syncLock')
type LockWindow = Window & { finish?: () => void }

/** Try the lock from a real window. A held action runs until `finish` is called or the window closes. */
function tryLock(page: Page, hold: boolean) {
  return page.evaluate(async hold => {
    const path = '/eidetic-pedantry/src/infra/storage/syncLock.ts'
    const { createSyncLock } = await import(/* @vite-ignore */ path) as LockModule
    const lock = createSyncLock('browser-test')
    if (!hold) return (await lock.tryRun(async () => {})).kind
    return new Promise<string>(resolve => {
      void lock.tryRun(() => {
        resolve('holding')
        return new Promise<void>(finish => { (window as LockWindow).finish = finish })
      }).then(({ kind }) => resolve(kind))
    })
  }, hold)
}

test('only one window holds the sync lock, until it finishes or closes', async ({ context }) => {
  const [first, second] = [await context.newPage(), await context.newPage()]
  for (const page of [first, second]) await page.goto('/eidetic-pedantry/tests/browser/index.html')
  expect(await tryLock(first, true)).toBe('holding')
  expect(await tryLock(second, false)).toBe('busy')
  await first.evaluate(() => (window as LockWindow).finish!())
  await expect.poll(() => tryLock(second, false)).toBe('ran')

  expect(await tryLock(first, true)).toBe('holding')
  expect(await tryLock(second, false)).toBe('busy')
  await first.close()
  await expect.poll(() => tryLock(second, false)).toBe('ran')
})
