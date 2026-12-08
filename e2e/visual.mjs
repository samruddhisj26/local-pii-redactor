// Screenshots at four widths, plus the checks that are easier to run while the
// page is in each state: no horizontal scroll, no accessibility violations,
// one error message and not two, reduced motion respected.

import { mkdir } from 'node:fs/promises'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { axeViolations, hasHorizontalScroll } from './accessibility.mjs'
import { PLACEHOLDER_TEXT, deanonymize, loadModel, openApp, redact, waitForWorker } from './flows.mjs'
import { useStubWorker } from './stubWorker.mjs'

const SHOT_DIR = fileURLToPath(new URL('../docs/screenshots/', import.meta.url))
const SCREENSHOT_WIDTHS = [320, 768, 1024, 1440]
const EXTRA_WIDTHS = [1920] // no screenshot, only the overflow check
const HEIGHT = 900

export async function runVisualChecks(run) {
  console.log('\nvisual checks: screenshots, overflow, accessibility')
  await mkdir(SHOT_DIR, { recursive: true })
  await realWorkerStates(run)
  await stubbedStates(run)
  await reducedMotion(run)
}

// One look at the page in the current state: a screenshot (when a name is
// given), the overflow check and the accessibility check.
async function inspect(run, page, width, state, { screenshot = true } = {}) {
  if (screenshot) await page.screenshot({ path: join(SHOT_DIR, `${state}-${width}.png`), fullPage: true })
  run.check(`${state} @${width}px: no horizontal scroll`, !(await hasHorizontalScroll(page)))
  const violations = await axeViolations(page)
  run.check(`${state} @${width}px: no accessibility violations`, violations.length === 0, violations.join(' | '))
}

async function realWorkerStates(run) {
  const { context, server } = run
  for (const width of [...SCREENSHOT_WIDTHS, ...EXTRA_WIDTHS]) {
    const shots = !EXTRA_WIDTHS.includes(width)
    const page = await context.newPage()
    await page.setViewportSize({ width, height: HEIGHT })
    await openApp(page, server.url)
    await inspect(run, page, width, 'start', { screenshot: shots })

    await loadModel(page)
    await redact(page, await page.locator('#input-text').inputValue())
    await inspect(run, page, width, 'results', { screenshot: shots })

    await deanonymize(page, PLACEHOLDER_TEXT)
    await inspect(run, page, width, 'deanonymize', { screenshot: shots })

    if (width === 1024) await focusRing(run, page)
    if (width === 1440) await underTheHood(run, page)
    await page.close()
  }
}

async function focusRing(run, page) {
  await page.getByRole('tab', { name: 'Redact' }).click()
  await page.getByRole('button', { name: 'Find PII' }).focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  const button = page.getByRole('button', { name: 'Find PII' })
  const isFocusVisible = await button.evaluate((element) => element.matches(':focus-visible'))
  const outline = await button.evaluate((element) => getComputedStyle(element).outlineWidth)
  run.check('keyboard focus shows an outline on buttons', isFocusVisible && parseFloat(outline) >= 2, `outline ${outline}`)
  // A screenshot of the element alone would cut the outline off, so take its box plus some margin.
  const box = await button.boundingBox()
  const margin = 12
  await page.screenshot({ path: join(SHOT_DIR, 'focus-ring.png'), clip: { x: box.x - margin, y: box.y - margin, width: box.width + 2 * margin, height: box.height + 2 * margin } })
}

async function underTheHood(run, page) {
  await page.getByRole('tab', { name: 'Redact' }).click()
  const summary = page.getByText('Under the hood')
  const wasClosed = !(await page.locator('details', { has: summary }).first().evaluate((element) => element.open))
  run.check('"Under the hood" is closed by default', wasClosed)
  await summary.click()
  await page.getByText('Main thread heartbeat').waitFor()
  await inspect(run, page, 1440, 'under-the-hood')
}

// Pages whose worker is a stub, in a throwaway context (service workers blocked
// so the route can answer; nothing is downloaded).
async function stubbedStates(run) {
  const profile = await mkdtemp(join(tmpdir(), 'pii-e2e-stub-'))
  const context = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: true, serviceWorkers: 'block' })
  try {
    for (const width of SCREENSHOT_WIDTHS) {
      for (const [mode, state] of [['loading', 'loading'], ['crash', 'error']]) {
        const page = await newStubPage(context, run.server.url, mode, width)
        await page.getByRole('button', { name: 'Load model' }).click()
        if (mode === 'loading') await page.getByRole('progressbar').waitFor()
        else await page.getByRole('alert').first().waitFor()
        if (mode === 'error') {
          const alerts = await page.getByRole('alert').count()
          run.check(`error @${width}px: a worker crash during load shows one message`, alerts === 1, `${alerts} alerts`)
        }
        await inspect(run, page, width, state)
        await page.close()
      }
    }
  } finally {
    await context.close()
    await rm(profile, { recursive: true, force: true })
  }
}

async function newStubPage(context, url, mode, width) {
  await context.unroute('**/assets/redactor.worker-*.js')
  await useStubWorker(context, mode)
  const page = await context.newPage()
  await page.setViewportSize({ width, height: HEIGHT })
  await page.goto(url)
  await waitForWorker(page)
  return page
}

// The "Reading your text" placeholder pulses. It must not when the person asked for reduced motion.
async function reducedMotion(run) {
  const profile = await mkdtemp(join(tmpdir(), 'pii-e2e-motion-'))
  const context = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: true, serviceWorkers: 'block' })
  try {
    for (const motion of ['no-preference', 'reduce']) {
      await context.unroute('**/assets/redactor.worker-*.js')
      await useStubWorker(context, 'hang')
      const page = await context.newPage()
      await page.emulateMedia({ reducedMotion: motion })
      await page.goto(run.server.url)
      await waitForWorker(page)
      await page.getByRole('button', { name: 'Load model' }).click()
      await page.getByText(/Model ready/).waitFor()
      await page.getByRole('button', { name: 'Find PII' }).click()
      await page.getByText('Reading your text…').waitFor()
      const running = await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)
      run.check(`reduced motion "${motion}": ${motion === 'reduce' ? 'nothing animates' : 'the placeholder pulses'}`, motion === 'reduce' ? running === 0 : running > 0, `${running} running animations`)
      if (motion === 'no-preference') await page.screenshot({ path: join(SHOT_DIR, 'reading-1024.png'), fullPage: true })
      await page.close()
    }
  } finally {
    await context.close()
    await rm(profile, { recursive: true, force: true })
  }
}
