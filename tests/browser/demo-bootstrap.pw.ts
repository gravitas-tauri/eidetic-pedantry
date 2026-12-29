import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { expect, test } from '@playwright/test'

const origin = 'http://127.0.0.1:4180'
const appUrl = `${origin}/eidetic-pedantry/`
let server: ChildProcess | undefined

test.beforeAll(async () => {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '4180', '--strictPort', '--bypass-lock'], {
    env: { ...process.env, VITE_DEMO_DATA: '1', NO_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const child = server
  await new Promise<void>((resolve, reject) => {
    let output = ''
    const timer = setTimeout(() => reject(new Error(`Demo server did not start: ${output}`)), 20_000)
    const finish = (error?: Error) => {
      clearTimeout(timer)
      if (error) reject(error)
      else resolve()
    }
    child.stdout!.on('data', chunk => {
      output += String(chunk)
      if (output.includes('http://127.0.0.1:4180/')) finish()
    })
    child.stderr!.on('data', chunk => { output += String(chunk) })
    child.once('error', finish)
    child.once('exit', code => finish(new Error(`Demo server exited (${code}): ${output}`)))
  })
})

test.afterAll(async () => {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, 'exit')
    server.kill('SIGTERM')
    await exited
  }
})

test('demo bootstrap isolates learner data and resets edits and selections on reload', async ({ page }) => {
  test.setTimeout(60_000)
  // Establish the origin without starting the app, then create real learner-data sentinels.
  await page.route(appUrl, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await page.goto(appUrl)
  await page.unroute(appUrl)
  await page.evaluate(async () => {
    localStorage.setItem('study.filters.v1', 'normal filter sentinel')
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('eidetic-pedantry', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('sentinel').put('learner data', 'value')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => { request.result.close(); resolve() }
    })
  })

  await page.goto(appUrl)
  const repeat = page.getByRole('button', { name: /Repeat last selection/i })
  await expect(repeat).toContainText(/school/i, { timeout: 30_000 })
  await page.getByRole('button', { name: 'Saved filters' }).click()
  const rows = page.locator('.saved-row')
  await expect(rows).toHaveCount(3)
  for (const name of [/school/i, /travel/i, /verbs/i]) await expect(rows.filter({ hasText: name })).toHaveCount(1)
  const school = rows.filter({ hasText: /school/i })
  await school.getByRole('button', { name: 'Rename' }).click()
  await page.getByLabel('Filter name').fill('Edited school filter')
  await page.getByRole('button', { name: 'Save name' }).click()
  await expect(school).toContainText('Edited school filter')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(repeat).toContainText('Edited school filter')

  await page.getByRole('link', { name: 'Library', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '80 notes' })).toBeVisible()
  const deckFilter = page.getByRole('combobox', { name: /^Deck/ })
  const decks = deckFilter.locator('option')
  await expect(decks).toHaveCount(5)
  for (const value of (await decks.evaluateAll(options => options.map(option => (option as HTMLOptionElement).value))).filter(Boolean)) {
    await deckFilter.selectOption(value)
    await expect(page.getByRole('status').filter({ hasText: '20 notes' })).toBeVisible()
  }
  await deckFilter.selectOption('')
  const first = page.locator('.note-row').first()
  const original = await first.locator('.note-target-text').innerText()
  await first.locator('[data-edit]').click()
  await page.getByLabel(/Target text/).fill('Unique demo edit sentinel')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByText('Unique demo edit sentinel', { exact: true })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('status').filter({ hasText: '80 notes' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Unique demo edit sentinel', { exact: true })).toHaveCount(0)
  await expect(page.getByText(original, { exact: true }).first()).toBeVisible()
  await page.getByRole('link', { name: 'Study', exact: true }).click()
  await expect(repeat).toContainText(/school/i)
  await expect(repeat).not.toContainText('Edited school filter')
  await page.getByRole('button', { name: 'Saved filters' }).click()
  await expect(rows).toHaveCount(3)
  for (const name of [/school/i, /travel/i, /verbs/i]) await expect(rows.filter({ hasText: name })).toHaveCount(1)
  await expect(page.getByText('Edited school filter', { exact: true })).toHaveCount(0)

  const sentinel = await page.evaluate(async () => {
    const filter = localStorage.getItem('study.filters.v1')
    const value = await new Promise<unknown>((resolve, reject) => {
      const request = indexedDB.open('eidetic-pedantry')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        if (!db.objectStoreNames.contains('sentinel')) { db.close(); resolve(undefined); return }
        const transaction = db.transaction('sentinel')
        const read = transaction.objectStore('sentinel').get('value')
        transaction.oncomplete = () => { db.close(); resolve(read.result) }
        transaction.onabort = () => { db.close(); reject(transaction.error) }
      }
    })
    return { filter, value }
  })
  expect(sentinel).toEqual({ filter: 'normal filter sentinel', value: 'learner data' })
})