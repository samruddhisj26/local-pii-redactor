// End-to-end run in the installed Google Chrome (no browser download), against
// the PRODUCTION build served by `vite preview`.
//
//   npm run build && node e2e/run.mjs [--baseline] [--screenshots] [--profile DIR] [--port N]
//
// Three phases share one browser profile, like one person's browser would:
//   1. first load   cold app (and, with a fresh profile, a cold model download)
//   2. warm reload  same profile, network on
//   3. offline      the preview server is stopped AND the browser is set offline
//
// --profile DIR  reuse a profile between runs (keeps the 110 MB model cached)
// --baseline     only phases 1 and 2, and no checks about hosts, service worker or CSP
// --screenshots  also run the visual checks and save screenshots to docs/screenshots/

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { makeChecks } from './checks.mjs'
import { OTHER_SITE_URL, PROBE_URL, SAMPLE_PII, SECOND_TEXT_PII } from './flows.mjs'
import { formatHostTable, recordNetwork, requestsContaining } from './netlog.mjs'
import { startPreview } from './server.mjs'
import { forgetAppFiles, runFirstLoad, runOffline, runWarmReload } from './phases.mjs'
import { runVisualChecks } from './visual.mjs'

const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)

// The model comes from huggingface.co, which redirects the big file to a CDN
// host under hf.co (observed: us.aws.cdn.hf.co; the name varies by region).
// blob: is the worker's in-memory wrapper (src/worker/createRedactorWorker.ts); it never touches the network.
const isExpectedHost = (host, appUrl) => host === new URL(appUrl).host || host === 'blob:' || host === 'huggingface.co' || host.endsWith('.hf.co')

// Requests the test makes on purpose to see the browser refuse them; they must
// not count as problems of the app.
const isOwnProbe = (text) => text.includes(PROBE_URL) || text.includes(OTHER_SITE_URL)

const port = Number(option('port', 5180))
const isBaseline = flag('baseline')
const givenProfile = option('profile', null)
const profileDir = givenProfile ?? (await mkdtemp(join(tmpdir(), 'pii-e2e-profile-')))

const { check, summary } = makeChecks()

// A phase that throws (a timeout, say) counts as one failed check; the later
// phases and the report still run.
async function attempt(name, phase) {
  try {
    await phase()
  } catch (error) {
    check(`phase "${name}" ran to the end`, false, String(error.message ?? error).split('\n')[0])
  }
}
const server = await startPreview(port)
let context = null

try {
  context = await chromium.launchPersistentContext(profileDir, {
    channel: 'chrome',
    headless: true,
    viewport: { width: 1280, height: 900 },
    acceptDownloads: false,
  })
  const net = recordNetwork(context)
  const problems = { consoleErrors: [], pageErrors: [] }
  context.on('console', (message) => {
    const text = `${message.text()} [${message.location().url}]`
    if (message.type() === 'error' && !isOwnProbe(text)) problems.consoleErrors.push(text)
  })
  context.on('weberror', (error) => problems.pageErrors.push(String(error.error())))

  const run = { context, net, server, check, isBaseline, problems }

  console.log(`Chrome ${context.browser()?.version() ?? ''}, profile ${givenProfile ? givenProfile : '(temporary)'}`)
  if (givenProfile) await attempt('forget old app files', () => forgetAppFiles(run))
  await attempt('first load', () => runFirstLoad(run))
  await attempt('warm reload', () => runWarmReload(run))
  if (flag('screenshots')) await attempt('visual checks', () => runVisualChecks(run))
  if (!isBaseline) await attempt('offline', () => runOffline(run))

  console.log('\nconsole errors and page errors (all phases)')
  check('no console errors', problems.consoleErrors.length === 0, problems.consoleErrors.join(' | '))
  check('no uncaught page or worker errors', problems.pageErrors.length === 0, problems.pageErrors.join(' | '))

  if (!isBaseline) {
    const firstLoadHosts = new Set(net.inPhase('first-load').map((entry) => entry.host))
    const unexpected = [...firstLoadHosts].filter((host) => !isExpectedHost(host, server.url))
    check('first load only contacts the app and Hugging Face', unexpected.length === 0, unexpected.join(', '))
    check('nothing is fetched from cdn.jsdelivr.net, ever', !net.entries.some((entry) => entry.host === 'cdn.jsdelivr.net'))
  }
  // The 'setup' page (reused profiles only) is closed while it is still loading, which aborts its requests.
  const errorResponses = net.entries.filter((entry) => entry.phase !== 'setup' && !isOwnProbe(entry.url) && (entry.status >= 400 || entry.failure))
  check('every request succeeded', errorResponses.length === 0, errorResponses.map((entry) => `${entry.status ?? entry.failure} ${entry.url}`).join(' | '))
  const leaks = requestsContaining(net.entries, [...SAMPLE_PII, ...SECOND_TEXT_PII])
  check('no request URL or body contains any pasted text', leaks.length === 0, leaks.map((entry) => entry.url).join(' | '))

  console.log('\nrequests by host, per phase')
  for (const phase of ['first-load', 'warm-reload', 'offline']) {
    console.log(`  ${phase}  (${net.inPhase(phase).filter((entry) => !isOwnProbe(entry.url)).length} requests, not counting the test's own probes)`)
    const entries = net.inPhase(phase).filter((entry) => !isOwnProbe(entry.url))
    console.log(formatHostTable(entries))
    if (flag('list')) for (const entry of entries) console.log(`      ${entry.method} ${entry.status ?? entry.failure} ${entry.fromServiceWorker ? 'sw' : '  '} ${entry.url.slice(0, 110)}`)
  }
} finally {
  await context?.close().catch(() => {})
  await server.stop()
  if (!givenProfile) await rm(profileDir, { recursive: true, force: true })
}

const { passed, failed, failures } = summary()
console.log(`\n${passed} checks passed, ${failed} failed${failed ? `: ${failures.join('; ')}` : ''}`)
process.exit(failed === 0 ? 0 : 1)
