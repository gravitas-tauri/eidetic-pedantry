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

/** Grants access at once, as if the person had chosen the account, unless the page sets `closeGoogle`. */
const googleScript = `globalThis.google = { accounts: { oauth2: { initTokenClient: ({ scope, callback, error_callback }) => ({
  requestAccessToken: () => globalThis.closeGoogle
    ? error_callback({ type: 'popup_closed' })
    : callback({ access_token: 'token-1', expires_in: 3600, scope }),
}) } } }`

type Drive = ReturnType<typeof simulatedDrive>

/** An installation with its own storage, controlled by the service worker. Answers Google from the simulation. */
async function install(browser: Browser, drive: Drive) {
  const context = await browser.newContext()
  const contacted: string[] = []
  /** `account` signs in someone other than the simulated Drive's owner. */
  const gate = { held: undefined as Promise<void> | undefined, account: undefined as string | undefined }
  await context.route(url => url.origin !== origin, async route => {
    const request = route.request()
    contacted.push(request.url())
    if (request.url() === 'https://accounts.google.com/gsi/client') return route.fulfill({ contentType: 'text/javascript', body: googleScript })
    await gate.held
    if (gate.account && request.url().includes('/drive/v3/about')) {
      return route.fulfill({ json: { user: { permissionId: gate.account } }, headers: { 'Access-Control-Allow-Origin': '*' } })
    }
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

/** The first note names its own deck, because two devices cannot yet combine decks with the same name. */
async function addNote(page: Page, text: string, meaning: string) {
  await page.goto(`${appUrl}#/library/add`)
  await page.getByLabel(/Target text/).fill(text)
  // Only the first note names a deck and chooses languages.
  const target = page.getByLabel('Target language')
  if (await target.count()) {
    await page.getByLabel('Deck name').fill(`Deck for ${text}`)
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

test('Settings connects, asks about existing history, pauses and reconnects', async ({ browser }) => {
  test.setTimeout(60_000)
  const drive = simulatedDrive()
  const phone = await install(browser, drive)
  await addNote(phone.page, 'maison', 'house')
  await connect(phone.page)
  await expect.poll(() => outcome(phone.page)).toBe('confirmed')
  await phone.context.close()

  const { page, context, contacted, gate } = await install(browser, drive)
  await page.setViewportSize({ width: 320, height: 640 })
  await addNote(page, 'jardin', 'garden')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  const row = page.getByRole('button', { name: 'Sync', exact: true })
  const dialog = page.getByRole('dialog', { name: 'Sync' })
  const choose = (name: string) => dialog.getByRole('button', { name, exact: true })
  await expect(row).toContainText('Not connected')
  await row.click()
  await choose('Cancel').click()
  await expect(row).toBeFocused()
  expect(contacted).toEqual([])

  // Keyboard only, from the row to the question.
  await page.keyboard.press('Enter')
  await choose('Continue').focus()
  await page.keyboard.press('Enter')
  await expect(choose('Choose Google account')).toBeFocused()
  expect(contacted).toEqual(['https://accounts.google.com/gsi/client'])
  await page.keyboard.press('Enter')
  await expect(dialog).toContainText('already has learning history')
  await expect(dialog.locator('.sync-message')).toBeFocused()
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)

  // Closing answers nothing. Declining leaves both sides alone.
  await page.keyboard.press('Escape')
  await expect(row).toBeFocused()
  await expect(row).toContainText('Choose whether to add existing history')
  await row.click()
  await choose('Stay disconnected').click()
  await expect(row).toContainText('Not connected')
  await expect(row).toBeFocused()
  expect(drive.files.size).toBe(1)
  expect(published(drive)).not.toContain('jardin')

  await row.click()
  await choose('Continue').click()
  await choose('Choose Google account').click()
  await choose('Add history').click()
  await expect(dialog.locator('p[role=status]')).toHaveText(/^Connected to Google Drive\. Last synced .+\.$/)
  expect(published(drive)).toContain('jardin')

  // A relaunch has no access. Nothing opens or contacts Google until the person asks.
  await page.goto(`${appUrl}#/data`)
  await page.reload()
  await expect(row).toContainText('Sync paused')
  const before = contacted.length
  await addNote(page, 'arbre', 'tree')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  expect(contacted).toHaveLength(before)
  await row.click()
  await page.evaluate(() => { Object.assign(globalThis, { closeGoogle: true }) })
  await choose('Reconnect').click()
  await expect(dialog.getByRole('alert')).toContainText('cancelled')
  await page.evaluate(() => { Object.assign(globalThis, { closeGoogle: false }) })
  gate.account = 'someone else'
  await choose('Reconnect').click()
  await expect(dialog.getByRole('alert')).toContainText('different Google account')
  expect(contacted.filter(url => url.includes('/files')).length).toBe(contacted.slice(0, before).filter(url => url.includes('/files')).length)
  expect(published(drive)).not.toContain('arbre')
  gate.account = undefined
  await choose('Choose another account').click()
  await expect(dialog.locator('p[role=status]')).toHaveText(/^Connected to Google Drive\. Last synced .+\.$/)
  expect(published(drive)).toContain('arbre')
  await choose('Close').click()
  await expect(row).toBeFocused()
  await context.close()
})

test('Sync now shows progress, explains failures and keeps the last time after a relaunch', async ({ browser }) => {
  const drive = simulatedDrive()
  const { page, context, gate } = await install(browser, drive)
  await page.setViewportSize({ width: 320, height: 640 })
  await addNote(page, 'maison', 'house')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await connect(page)
  await expect.poll(() => outcome(page)).toBe('confirmed')
  const row = page.getByRole('button', { name: 'Sync', exact: true })
  const dialog = page.getByRole('dialog', { name: 'Sync' })
  const status = dialog.locator('p[role=status]')
  const syncNow = dialog.getByRole('button', { name: 'Sync now', exact: true })
  await expect(row).toContainText('Last synced')
  await row.click()
  const second = await openWindow(context)
  await connect(second)
  await expect.poll(() => outcome(second)).toBe('confirmed')
  await second.goto(`${appUrl}#/data/sync`)

  let release = () => {}
  gate.held = new Promise(resolve => { release = resolve })
  await syncNow.focus()
  await page.keyboard.press('Enter')
  await expect(status).toHaveText('Connected to Google Drive. Syncing…')
  // A second window cannot compete, and says why.
  await second.getByRole('dialog').getByRole('button', { name: 'Sync now', exact: true }).click()
  await expect(second.getByRole('dialog').locator('p[role=status]')).toContainText('Another window was already syncing')
  await second.close()
  gate.held = undefined
  release()
  await expect(status).toHaveText(/^Connected to Google Drive\. Last synced /)
  await expect(syncNow).toBeFocused()

  const time = (await status.textContent())!.replace('Connected to Google Drive. ', '')
  await context.setOffline(true)
  await syncNow.click()
  await expect(status).toContainText('This device is offline.')
  await expect(status).toContainText(time)
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await page.reload()
  await expect(status).toHaveText(time)
  await expect(dialog).toContainText('Sync paused')
  await context.close()
})

test('a setting and a note changed on both devices are settled once in Settings', async ({ browser }) => {
  test.setTimeout(60_000)
  const drive = simulatedDrive()
  const phone = await install(browser, drive)
  const laptop = await install(browser, drive)
  await addNote(phone.page, 'maison', 'house')
  await connect(phone.page)
  await expect.poll(() => outcome(phone.page)).toBe('confirmed')
  await connect(laptop.page)
  await expect.poll(() => outcome(laptop.page)).toBe('joinUnconfirmed')
  await laptop.page.evaluate(() => globalThis.eideticSyncTest!.confirmJoin())

  const edit = async (page: Page, label: RegExp, text: string) => {
    await page.goto(`${appUrl}#/library`)
    await page.locator('.note-target-text').first().click()
    await page.getByLabel(label).fill(text)
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.locator('.note-target-text')).toHaveCount(1)
  }
  const theme = async (page: Page, value: string) => {
    await page.goto(`${appUrl}#/data/theme`)
    await page.getByRole('dialog').getByRole('combobox').selectOption(value)
    await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText('Settings saved.')).toBeVisible()
  }
  await edit(laptop.page, /^Meaning/, 'home')
  await theme(laptop.page, 'dark')
  await theme(laptop.page, 'light')
  expect(await exchangeNow(laptop.page)).toBe('confirmed')
  const { page, context } = phone
  await page.setViewportSize({ width: 320, height: 640 })
  await edit(page, /^Target text/, 'la maison')
  await theme(page, 'dark')
  const before = published(drive)
  expect(await exchangeNow(page)).toBe('choices')

  // Study never mentions it.
  await page.getByRole('link', { name: 'Study', exact: true }).click()
  await expect(page.getByRole('link', { name: 'New learning objective' })).toBeVisible()
  await expect(page.locator('main')).not.toContainText('disagree')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  const row = page.getByRole('button', { name: 'Sync', exact: true })
  const dialog = page.getByRole('dialog', { name: 'Sync' })
  await expect(row).toContainText('Your devices disagree. Choose what to keep.')
  await row.click()
  await expect(dialog).toContainText('On this device')
  await expect(dialog).toContainText('From another device')
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)

  // Cancelling writes nothing, after asking about typed text.
  await dialog.getByLabel(/^Meaning/).fill('house, home')
  const answers = ['dismiss', 'accept'] as const
  let asked = 0
  page.on('dialog', question => void question[answers[asked++]!]())
  await page.keyboard.press('Escape')
  await expect.poll(() => asked).toBe(1)
  await expect(dialog.getByLabel(/^Meaning/)).toHaveValue('house, home')
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(row).toBeFocused()
  expect(asked).toBe(2)
  expect(published(drive)).toBe(before)

  await row.click()
  await dialog.getByLabel(/^Meaning/).fill('house, home')
  await dialog.getByRole('button', { name: 'Save and sync' }).focus()
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('radio').first()).toBeFocused()
  await dialog.getByRole('radio', { name: /^light/ }).check()
  await dialog.getByRole('button', { name: 'Save and sync' }).click()
  await expect(dialog.locator('p[role=status]')).toHaveText(/^Connected to Google Drive\. Last synced /)
  await expect(dialog.locator('.sync-message')).toBeFocused()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.keyboard.press('Escape')
  await expect(row).toBeFocused()

  expect(await exchangeNow(laptop.page)).toBe('confirmed')
  expect(await exchangeNow(page)).toBe('confirmed')
  for (const device of [phone, laptop]) {
    await device.page.goto(`${appUrl}#/library`)
    await device.page.reload()
    await expect(device.page.locator('main')).toContainText('house, home')
    await expect(device.page.locator('html')).toHaveAttribute('data-theme', 'light')
    await device.context.close()
  }
  expect(context.pages()).toEqual([])
})

test('a note deleted on one device and changed on another is settled once in Settings', async ({ browser }) => {
  test.setTimeout(60_000)
  const drive = simulatedDrive()
  const phone = await install(browser, drive)
  const laptop = await install(browser, drive)
  await addNote(phone.page, 'maison', 'house')
  await connect(phone.page)
  await expect.poll(() => outcome(phone.page)).toBe('confirmed')
  await connect(laptop.page)
  await expect.poll(() => outcome(laptop.page)).toBe('joinUnconfirmed')
  await laptop.page.evaluate(() => globalThis.eideticSyncTest!.confirmJoin())

  await laptop.page.goto(`${appUrl}#/library`)
  await laptop.page.locator('.note-target-text').first().click()
  await laptop.page.getByLabel(/^Meaning/).fill('home')
  await laptop.page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(laptop.page.locator('.note-target-text')).toHaveCount(1)
  expect(await exchangeNow(laptop.page)).toBe('confirmed')

  const { page } = phone
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(`${appUrl}#/library`)
  await page.locator('.note-target-text').first().click()
  await page.getByRole('button', { name: 'Delete note' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete note' }).click()
  await expect(page.getByText('No notes yet.')).toBeVisible()
  const before = published(drive)
  expect(await exchangeNow(page)).toBe('choices')

  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  const row = page.getByRole('button', { name: 'Sync', exact: true })
  const dialog = page.getByRole('dialog', { name: 'Sync' })
  await row.click()
  await expect(dialog).toContainText(/On this device\s*· Deleted/)
  await expect(dialog.getByRole('textbox')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(row).toBeFocused()
  await expect(row).toContainText('Your devices disagree. Choose what to keep.')
  expect(published(drive)).toBe(before)

  await row.click()
  const keep = dialog.getByRole('radio', { name: /^Keep it/ })
  await dialog.getByRole('button', { name: 'Save and sync' }).focus()
  await page.keyboard.press('Enter')
  await expect(keep).toBeFocused()
  await expect(dialog).toContainText('Choose whether to keep this note.')
  await page.keyboard.press('Space')
  await expect(dialog.getByLabel(/^Meaning/)).toHaveValue('home')
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await dialog.getByRole('button', { name: 'Save and sync' }).click()
  await expect(dialog.locator('p[role=status]')).toHaveText(/^Connected to Google Drive\. Last synced /)
  await expect(dialog.locator('.sync-message')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(row).toBeFocused()

  expect(await exchangeNow(laptop.page)).toBe('confirmed')
  expect(await exchangeNow(page)).toBe('confirmed')
  for (const device of [phone, laptop]) {
    await expectNotes(device.page, 'maison')
    await device.context.close()
  }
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
  for (const marker of ['accounts.google.com', 'googleapis.com', 'eideticSyncTest', 'simulated-client', 'history-test', 'Choose Google account', 'eidetic-pedantry-sync-test']) {
    expect(connected, marker).toContain(marker)
    expect(ordinary, marker).not.toContain(marker)
  }
})
