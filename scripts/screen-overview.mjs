/* global URL, process, window, document, console */
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'

const root = fileURLToPath(new URL('../', import.meta.url))
const origin = 'http://127.0.0.1:4179'
const base = `${origin}/eidetic-pedantry/`
const screens = [
  { id: 'S01', name: 'Study', path: '/', ready: 'New learning objective' },
  { id: 'S02', name: 'Stats', path: '/study/stats', ready: 'Retention' },
  { id: 'S03', name: 'Library', path: '/library', ready: 'Bahnhof' },
  { id: 'S04', name: 'Decks', path: '/library/decks', ready: 'German verbs' },
  { id: 'S05', name: 'Review grammar', path: '/library/link-words', ready: 'Choose' },
  { id: 'S06', name: 'Add note', path: '/library/add', ready: 'Target text' },
  { id: 'S07', name: 'Edit note', path: '/library/notes/demo-school-1/edit', route: '/library/notes/:noteId/edit', ready: 'Target text' },
  { id: 'S09', name: 'Settings', path: '/data', ready: 'Theme' },
  { id: 'S10', name: 'Import notes', path: '/data/import', ready: 'file' },
  { id: 'S11', name: 'Back up data', dialog: true, path: '/data/backup', ready: 'Backup ready' },
  { id: 'S12', name: 'Restore backup', dialog: true, path: '/data/restore', ready: 'backup' },
  { id: 'S13', name: 'Purge local data', dialog: true, path: '/data/purge', ready: 'permanently' },
  { id: 'S17', name: 'German verbs', path: '/library/decks/demo-verbs', route: '/library/decks/:deckId', ready: 'Everyday actions' },
  { id: 'S18', name: 'Select a deck', path: '/study/decks', ready: 'German verbs' },
  { id: 'S19', name: 'Saved filters', path: '/study/filters', ready: 'School' },
  { id: 'S20', name: 'New learning objective', path: '/study/objective', ready: 'Word types' },
  { id: 'S21', name: 'Suspended cards', path: '/study/suspended', ready: 'No suspended cards' },
  { id: 'S22', name: 'Theme', dialog: true, path: '/data/theme', ready: 'Theme' },
  { id: 'S23', name: 'Session defaults', dialog: true, path: '/data/session-defaults', ready: 'Minimum new' },
]

/** Shown only in the sync test configuration. Elsewhere this address closes to Settings. */
const unavailable = ['/data/sync']

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '4179', '--strictPort', '--bypass-lock'], {
  cwd: root, env: { ...process.env, VITE_DEMO_DATA: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
})
let serverOutput = ''
server.stdout.on('data', chunk => { serverOutput += chunk })
server.stderr.on('data', chunk => { serverOutput += chunk })
let serverError
server.on('error', error => { serverError = error })
let browser

try {
  // Wait for this subprocess, not merely an HTTP response from an unrelated server.
  for (let i = 0; i < 200 && !/Local:\s+http/.test(serverOutput); i++) {
    if (serverError || server.exitCode !== null) throw serverError ?? new Error(`Vite exited: ${serverOutput}`)
    await delay(100)
  }
  if (!/Local:\s+http/.test(serverOutput)) throw new Error(`Vite did not start: ${serverOutput}`)

  browser = await chromium.launch()
  await mkdir(new URL('../test-results/', import.meta.url), { recursive: true })
  const phone = { device: 'iPhone', viewport: { width: 390, height: 844 }, file: 'screen-overview-iphone.html' }
  const tablet = { device: 'iPad', viewport: { width: 820, height: 1180 }, file: 'screen-overview-ipad.html' }
  const pages = await Promise.all([generateOverview(phone, tablet), generateOverview(tablet, phone)])
  for (const { file, html } of pages) {
    await writeFile(new URL(`../test-results/${file}`, import.meta.url), html)
    console.log(`Wrote test-results/${file}`)
  }
} finally {
  try {
    await browser?.close()
  } finally {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill('SIGTERM')
      await Promise.race([new Promise(resolve => server.once('exit', resolve)), delay(3000)])
      if (server.exitCode === null && server.signalCode === null) {
        server.kill('SIGKILL')
        await new Promise(resolve => server.once('exit', resolve))
      }
    }
  }
}

async function generateOverview({ device, viewport, file }, other) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, serviceWorkers: 'block' })
  const page = await context.newPage()
  await page.goto(base)
  await expect(page.getByRole('heading', { level: 1, name: 'Study', exact: true })).toBeVisible()
  const routes = (await page.evaluate(async () => {
    const { routes } = await import('/eidetic-pedantry/src/app/router.ts')
    return routes.filter(route => !route.redirect).map(route => route.path)
  })).filter(path => !unavailable.includes(path))
  const inventory = screens.map(screen => screen.route ?? screen.path)
  if (new Set(screens.map(screen => screen.id)).size !== screens.length || new Set(inventory).size !== screens.length || routes.length !== inventory.length || routes.some(route => !inventory.includes(route))) {
    throw new Error(`Screen inventory does not match router: ${JSON.stringify({ routes, inventory })}`)
  }

  const captures = []
  async function capture(screen) {
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.evaluate(() => document.fonts.ready)
    const image = await page.screenshot({ fullPage: true, animations: 'disabled' })
    captures.push({ ...screen, image: image.toString('base64') })
    console.log(`${device} ${screen.id} ${screen.name}`)
  }
  for (const screen of screens) {
    await page.goto(`${base}#${screen.path}`, { waitUntil: 'networkidle' })
    await expect(page.locator('h1')).toHaveText(screen.dialog ? 'Settings' : screen.name)
    const content = screen.dialog ? page.getByRole('dialog', { name: screen.name }) : page
    await expect(content.getByText(screen.ready, { exact: false }).first()).toBeVisible()
    await expect(page.getByText(/^Loading .+…$/)).toHaveCount(0)
    if (screen.id === 'S06') await expect(page.getByLabel(/^Target text/)).toBeVisible()
    if (screen.id === 'S07') {
      await expect(page.locator('textarea').first()).toHaveValue('livre')
      await expect(page.getByText(/Linked to livre/).first()).toBeVisible()
    }
    await capture(screen)
    if (screen.id === 'S05') {
      const choice = page.getByRole('button', { name: /Choose word/ }).first()
      await choice.focus()
      await capture({ id: 'S16', name: 'Review grammar — focused choice' })
    }
  }

  await page.goto(`${base}#/`, { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'New learning objective' }).click()
  await page.getByRole('button', { name: 'Start session', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Reveal answer' })).toBeVisible()
  await expect(page.locator('h1')).toHaveText(/^Card 1 of \d+$/)
  await capture({ id: 'S14', name: 'Study — prompt' })
  await page.getByRole('button', { name: 'Reveal answer' }).click()
  await expect(page.locator('.answer')).toBeVisible()
  await capture({ id: 'S15', name: 'Study — answer revealed' })

  captures.sort((left, right) => left.id.localeCompare(right.id))
  const cards = captures.map(({ id, name, image }) => `<section id="${id}"><h2>${id} — ${name}</h2><p><a href="${other.file}#${id}">View ${id} on ${other.device}</a></p><div class="screenshot"><img src="data:image/png;base64,${image}" alt="${name} screenshot"><span class="boundary" aria-hidden="true"></span></div></section>`).join('\n')
  const links = captures.map(({ id, name }) => `<li><a href="#${id}">${id} — ${name}</a></li>`).join('\n')
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${device} screen overview</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:2rem;color:#172321;background:#f7f6f2}main{max-width:1100px;margin:auto}nav ul{columns:2;padding-left:1.5rem}section{margin:2rem 0}.screenshot{position:relative;width:${viewport.width}px;border:1px solid #888}.screenshot img{display:block;width:100%;height:auto}.boundary{position:absolute;top:${viewport.height}px;left:0;right:0;border-top:3px dashed #e00045;pointer-events:none}.boundary::after{content:'${viewport.height}px viewport boundary';position:absolute;right:0;top:-1.6em;background:#e00045;color:white;font-size:12px;padding:0 4px}.scroll{overflow-x:auto}@media(max-width:500px){nav ul{columns:1}}</style></head>
<body><main><h1>${device} screen overview</h1><p>Open this file in a browser and scroll to review the full screenshots. The dashed line marks the bottom of the initial ${viewport.width} × ${viewport.height} viewport. Use the IDs when recording observations in the <a href="../docs/design/screen-review-log.md">screen review log</a>.</p><p>Generated from synthetic fixtures in an isolated temporary Chromium session. Run <code>npm run screen:overview</code> again after app changes; this is not a live preview. Chromium does not reproduce Safari behaviour or device safe-area insets. These selected states do not cover every interaction, empty state or error.</p><nav aria-label="Screens"><ul>${links}</ul></nav><div class="scroll">${cards}</div></main></body></html>`
  return { file, html }
}
