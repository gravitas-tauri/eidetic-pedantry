import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { simulatedDrive } from '../simulated-drive'

const origin = 'http://127.0.0.1:4181'
const appUrl = `${origin}/eidetic-pedantry-sync-test/`
const vite = 'node_modules/vite/bin/vite.js'
const env = { ...process.env, VITE_GOOGLE_CLIENT_ID: 'simulated-client', NO_COLOR: '1' }
let folder = ''
let server: ChildProcess | undefined

const build = (mode: string) =>
  promisify(execFile)(process.execPath, [vite, 'build', '--mode', mode, '--outDir', join(folder, mode), '--logLevel', 'error'], { env })

test.beforeAll(async () => {
  test.setTimeout(120_000)
  folder = await mkdtemp(join(tmpdir(), 'eidetic-sync-'))
  await build('sync-test')
  server = spawn(process.execPath, [vite, 'preview', '--mode', 'sync-test', '--outDir', join(folder, 'sync-test'), '--host', '127.0.0.1', '--port', '4181', '--strictPort'], { env, stdio: 'ignore' })
  await expect.poll(() => fetch(appUrl).then(response => response.ok, () => false), { timeout: 20_000 }).toBe(true)
})

test.afterAll(async () => {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, 'exit')
    server.kill('SIGTERM')
    await exited
  }
  if (folder) await rm(folder, { recursive: true })
})

/** Grants access at once, as if the person had chosen the account. */
const googleScript = `globalThis.google = { accounts: { oauth2: { initTokenClient: ({ scope, callback }) => ({
  requestAccessToken: () => callback({ access_token: 'token-1', expires_in: 3600, scope }),
}) } } }`

type Drive = ReturnType<typeof simulatedDrive>

/** An installation with its own storage, controlled by the service worker. Answers Google from the simulation. */
async function install(browser: Browser, drive: Drive) {
  const context = await browser.newContext()
  const contacted: string[] = []
  const gate = { held: undefined as Promise<void> | undefined }
  await context.route(url => url.origin !== origin, async route => {
    const request = route.request()
    contacted.push(request.url())
    if (request.url() === 'https://accounts.google.com/gsi/client') return route.fulfill({ contentType: 'text/javascript', body: googleScript })
    await gate.held
    const response = await drive.respond(request.url(), { method: request.method(), headers: request.headers(), body: request.postData() })
    return route.fulfill({
      status: response.status, body: await response.text(),
      headers: { ...Object.fromEntries(response.headers), 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Location' },
    })
  })
  const page = await openWindow(context)
  return { context, page, contacted, gate }
}

async function openWindow(context: BrowserContext) {
  const page = await context.newPage()
  await page.goto(appUrl)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller && !!globalThis.eideticSyncTest)
  return page
}

const connect = (page: Page) => page.evaluate(async () => {
  const sync = globalThis.eideticSyncTest!
  await sync.prepare()
  return (await sync.connect()).kind
})
const outcome = (page: Page) => page.evaluate(() => globalThis.eideticSyncTest!.state.outcome?.kind)
const exchangeNow = (page: Page) => page.evaluate(async () => (await globalThis.eideticSyncTest!.exchangeNow()).kind)
const published = (drive: Drive) => [...drive.files.values()].map(file => file.contents).join('\n')

async function addNote(page: Page, text: string, meaning: string) {
  await page.goto(`${appUrl}#/library/add`)
  await page.getByLabel(/Target text/).fill(text)
  // Only the first note chooses languages.
  const target = page.getByLabel('Target language')
  if (await target.count()) {
    await target.selectOption({ label: 'French' })
    await page.getByLabel('Base language').selectOption({ label: 'English' })
  }
  await page.getByLabel(/^Meaning/).fill(meaning)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.note-target-text', { hasText: text })).toBeVisible()
}

async function expectNotes(page: Page, ...texts: string[]) {
  await page.getByRole('link', { name: 'Library', exact: true }).click()
  await expect(page.locator('.note-target-text')).toHaveText(texts, { useInnerText: true })
}

test('two installations converge through a simulated Drive', async ({ browser }) => {
  test.setTimeout(60_000)
  const drive = simulatedDrive()
  const phone = await install(browser, drive)
  const laptop = await install(browser, drive)
  await addNote(phone.page, 'maison', 'house')
  await addNote(laptop.page, 'jardin', 'garden')
  expect([...phone.contacted, ...laptop.contacted]).toEqual([])

  expect(await connect(phone.page)).toBe('connected')
  await expect.poll(() => outcome(phone.page)).toBe('confirmed')
  expect([...drive.files.values()].map(file => file.appProperties.collection)).toEqual(['history-test'])

  // Connecting alone must not combine the two.
  expect(await connect(laptop.page)).toBe('connected')
  await expect.poll(() => outcome(laptop.page)).toBe('joinUnconfirmed')
  await expectNotes(laptop.page, 'jardin')
  expect(published(drive)).not.toContain('jardin')
  expect(await laptop.page.evaluate(async () => (await globalThis.eideticSyncTest!.confirmJoin()).kind)).toBe('confirmed')

  // A regained connection brings the phone up to date without a request.
  await phone.page.evaluate(() => { window.dispatchEvent(new Event('online')) })
  await expect.poll(() => [...drive.files.values()].every(file => file.contents.includes('maison') && file.contents.includes('jardin'))).toBe(true)
  expect(await exchangeNow(phone.page)).toBe('confirmed')
  for (const { page } of [phone, laptop]) {
    await page.getByRole('link', { name: 'Study', exact: true }).click()
    await page.getByRole('link', { name: 'Library', exact: true }).click()
    await expect(page.locator('.note-target-text')).toHaveCount(2)
  }

  // Everything still works after a relaunch without a connection or access.
  const before = phone.contacted.length
  await phone.context.setOffline(true)
  await phone.page.reload()
  await expect(phone.page.locator('.note-target-text')).toHaveCount(2)
  expect(await exchangeNow(phone.page)).toBe('notReady')
  expect(phone.contacted).toHaveLength(before)
  await phone.context.close()
  await laptop.context.close()
})

test('reviews are sent at the end of a session', async ({ browser }) => {
  const drive = simulatedDrive()
  const { page, context, contacted } = await install(browser, drive)
  await addNote(page, 'maison', 'house')
  await addNote(page, 'jardin', 'garden')
  await connect(page)
  await expect.poll(() => outcome(page)).toBe('confirmed')

  await page.getByRole('link', { name: 'Study', exact: true }).click()
  await page.getByRole('link', { name: 'New learning objective' }).click()
  await page.getByRole('button', { name: 'Start session', exact: true }).click()
  await page.getByRole('button', { name: 'Reveal answer' }).click()
  const before = contacted.length
  await page.locator('[data-grade="good"]').click()
  await expect(page.getByRole('button', { name: 'Reveal answer' })).toBeVisible()
  expect(contacted).toHaveLength(before)
  expect(published(drive)).not.toContain('cardReviewed')

  await page.getByRole('button', { name: 'End session' }).click()
  await expect(page.getByText('You reviewed 1 of')).toBeVisible()
  await expect.poll(() => published(drive)).toContain('cardReviewed')
  await context.close()
})

test('a second window is busy while the first exchanges', async ({ browser }) => {
  const drive = simulatedDrive()
  const { page, context, contacted, gate } = await install(browser, drive)
  await connect(page)
  await expect.poll(() => outcome(page)).toBe('confirmed')
  const second = await openWindow(context)
  await connect(second)
  await expect.poll(() => outcome(second)).toBe('confirmed')

  let release = () => {}
  gate.held = new Promise(resolve => { release = resolve })
  const before = contacted.length
  const running = exchangeNow(page)
  await expect.poll(() => contacted.length).toBe(before + 1)
  expect(await exchangeNow(second)).toBe('busy')
  expect(contacted).toHaveLength(before + 1)
  gate.held = undefined
  release()
  expect(await running).toBe('confirmed')
  await context.close()
})

test('the ordinary build leaves sync out', async () => {
  test.setTimeout(60_000)
  const files = async (mode: string) => {
    const entries = await readdir(join(folder, mode), { recursive: true })
    const scripts = entries.filter(name => name.endsWith('.js'))
    return (await Promise.all(scripts.map(name => readFile(join(folder, mode, name), 'utf8')))).join('\n')
  }
  await build('production')
  const ordinary = await files('production')
  const connected = await files('sync-test')
  for (const marker of ['accounts.google.com', 'googleapis.com', 'eideticSyncTest', 'simulated-client', 'history-test', 'eidetic-pedantry-sync-test']) {
    expect(connected, marker).toContain(marker)
    expect(ordinary, marker).not.toContain(marker)
  }
})
