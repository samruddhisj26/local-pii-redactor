// The three phases of one run. Each one only drives the page and records
// checks; browser, server and network log come in through `run`.

import {
  PLACEHOLDER_TEXT,
  OTHER_SITE_URL,
  PROBE_URL,
  SAMPLE_PII,
  SECOND_TEXT,
  clearSession,
  deanonymize,
  inspectStorage,
  loadModel,
  mappingCount,
  openApp,
  redact,
  toggleMapping,
  waitForWorker,
} from './flows.mjs'

const SAMPLE_PLACEHOLDERS = ['[PERSON_1]', '[PERSON_2]', '[ORG_1]', '[LOCATION_1]', '[EMAIL_1]', '[PHONE_1]', '[IP_ADDRESS_1]', '[CREDIT_CARD_1]', '[API_KEY_1]']

// Only for a profile reused between runs: a service worker left by an earlier
// build would keep serving that build's files (that is its job). Drop it and the
// app's cache, and keep the model cache, so "first load" is a first load of the
// app but not another 110 MB download.
export async function forgetAppFiles({ context, net, server }) {
  net.setPhase('setup')
  const page = await context.newPage()
  await page.goto(server.url)
  await page.evaluate(async () => {
    for (const registration of await navigator.serviceWorker.getRegistrations()) await registration.unregister()
    for (const name of await caches.keys()) if (name.startsWith('app-shell-')) await caches.delete(name)
  })
  await page.close()
}

export async function runFirstLoad({ context, net, server, check, isBaseline }) {
  console.log('\nphase 1: first load')
  net.setPhase('first-load')
  const page = await context.newPage()
  await openApp(page, server.url)
  const loadMs = await loadModel(page)
  check('model loads', true, `${(loadMs / 1000).toFixed(1)} s`)
  net.setPhase('after-model')

  const first = await redact(page, (await page.locator('#input-text').inputValue()))
  console.log(`    redacted sample:\n${first.replace(/^/gm, '      | ')}`)
  check('sample text: every placeholder kind is present', SAMPLE_PLACEHOLDERS.every((p) => first.includes(p)), SAMPLE_PLACEHOLDERS.filter((p) => !first.includes(p)).join(' '))
  check('sample text: none of the personal strings survive', SAMPLE_PII.every((s) => !first.includes(s)), SAMPLE_PII.filter((s) => first.includes(s)).join(' | '))

  const second = await redact(page, SECOND_TEXT)
  console.log(`    redacted second text: ${second}`)
  check('repeated name reuses its placeholder', second.split('[PERSON_1]').length - 1 === 2, second)
  check('a new name gets the next number', second.includes('[PERSON_3]'))
  check('repeated phone number reuses its placeholder', second.includes('[PHONE_1]'))

  // The text already contains "[PERSON_1]", which is Maria's placeholder, so she is given a new number.
  const collision = await redact(page, 'The note mentions [PERSON_1] literally. Maria Okafor signed it.')
  console.log(`    redacted with a literal placeholder: ${collision}`)
  const rows = (await toggleMapping(page)).rows.filter((row) => row.includes('Maria Okafor'))
  check('one person holding two placeholders is one mapping row', rows.length === 1 && rows[0].includes('[PERSON_1]') && rows[0].includes('[PERSON_4]'), rows.join(' | '))
  check('the table explains the two placeholders', await page.getByText(/A row with two placeholders is one entity/).isVisible())
  await toggleMapping(page)

  await redact(page, 'The weather is nice today.')
  check('text without personal data says so', await page.getByText('No personal data found.').isVisible())

  const restored = await deanonymize(page, PLACEHOLDER_TEXT)
  console.log(`    restored: ${restored.restored} | ${restored.summary} | unknown: ${restored.unknown}`)
  check('de-anonymize puts the three known originals back', restored.restored.includes('Maria Okafor') && restored.restored.includes('Daniel Reyes') && restored.restored.includes('maria.okafor@acme-corp.example'), restored.restored)
  check('de-anonymize reports 3 replaced', /^3 placeholders replaced/.test(restored.summary), restored.summary)
  check('de-anonymize lists the unknown placeholder and leaves it in place', restored.unknown.join() === '[PERSON_77]' && restored.restored.includes('[PERSON_77]'), restored.unknown.join())

  const afterModel = net.inPhase('after-model').filter((entry) => entry.host !== 'blob:')
  check('no network request (blob: URLs excluded) while redacting, redacting again and de-anonymizing after the model is ready', afterModel.length === 0, afterModel.map((entry) => entry.url).join(' | '))
  net.setPhase('first-load')

  const shown = await toggleMapping(page)
  check('mapping table shows after "Show mapping"', shown.tableVisible && shown.rows.length > 0, `${shown.rows.length} rows`)
  const hidden = await toggleMapping(page)
  check('mapping table hides after "Hide mapping"', !hidden.tableVisible)

  const before = await mappingCount(page)
  await clearSession(page)
  check('clear session empties the mapping', before > 0 && (await mappingCount(page)) === 0, `${before} -> 0`)
  await redact(page, SAMPLE_PII.slice(0, 2).join(' met '))
  const filled = await mappingCount(page)
  check('mapping is filled again before the reload', filled > 0, `${filled}`)

  const stored = await inspectStorage(page, context)
  check('localStorage and sessionStorage are empty', Object.keys(stored.localStorage).length === 0 && Object.keys(stored.sessionStorage).length === 0)
  check('IndexedDB holds no databases', stored.indexedDb.length === 0, stored.indexedDb.join())
  check('no cookies', stored.cookies.length === 0 && stored.documentCookie === '')
  check('the URL carries nothing', stored.href === server.url, stored.href)
  const cachedText = stored.cacheKeys.filter((key) => SAMPLE_PII.some((s) => decodeURIComponent(key.url).includes(s)))
  check('Cache Storage keys contain no pasted text', cachedText.length === 0)
  console.log(`    cache storage: ${[...new Set(stored.cacheKeys.map((key) => key.cache))].join(', ')} (${stored.cacheKeys.length} entries)`)

  if (!isBaseline) await checkServiceWorker(page, check)

  await page.reload()
  await waitForWorker(page)
  check('after a reload the mapping is gone', (await mappingCount(page)) === 0)
  await page.close()
}

// The network is on here, so a request that does not get through was stopped
// by the browser's policy and not by a missing connection.
async function checkContentSecurityPolicy(page, check) {
  const tryFetch = (url) => fetch(url, { mode: 'no-cors' }).then(() => 'reached', () => 'blocked')
  const meta = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
  check('the page carries a Content-Security-Policy meta tag', Boolean(meta), meta ?? '')
  const fromPage = await page.evaluate(tryFetch, OTHER_SITE_URL)
  check('CSP: the page cannot send a request to another site', fromPage === 'blocked', fromPage)
  const workers = page.workers()
  const fromWorker = workers.length > 0 ? await workers[0].evaluate(tryFetch, OTHER_SITE_URL) : 'no worker'
  console.log(`    probe from the worker to ${OTHER_SITE_URL}: ${fromWorker}`)
  check('CSP: the worker cannot send a request to another site', fromWorker === 'blocked', fromWorker)
}

async function checkServiceWorker(page, check) {
  const worker = await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    const cacheNames = await caches.keys()
    const appCache = cacheNames.find((name) => name.startsWith('app-shell-'))
    const cached = appCache ? (await (await caches.open(appCache)).keys()).map((request) => new URL(request.url).pathname) : []
    return { controlled: navigator.serviceWorker.controller !== null, cacheNames, cached }
  })
  console.log(`    caches: ${worker.cacheNames.join(', ')}; ${worker.cached.length} app files cached`)
  check('the service worker is active and controls the page', worker.controlled)
  const missing = ['.wasm', '.mjs', 'redactor.worker', 'index-', '.css', '/favicon.svg'].filter((part) => !worker.cached.some((path) => path.includes(part)))
  check('the app cache holds page, scripts, worker, runtime loader, wasm and styles', worker.cached.length > 0 && missing.length === 0, missing.join(', '))
  check('the model cache is separate from the app cache', worker.cacheNames.includes('transformers-cache'))
}

export async function runWarmReload({ context, net, server, check, isBaseline }) {
  console.log('\nphase 2: warm reload (same profile, network on)')
  net.setPhase('warm-reload')
  const page = await context.newPage()
  await openApp(page, server.url)
  const loadMs = await loadModel(page)
  const text = await redact(page, SAMPLE_PII.slice(0, 2).join(' met '))
  check('model loads and redacts again', text.includes('[PERSON_1]'), `${(loadMs / 1000).toFixed(1)} s`)
  const model = net.inPhase('warm-reload').filter((entry) => entry.host.endsWith('huggingface.co') || entry.host.endsWith('hf.co'))
  check('no request to Hugging Face once the model is cached', model.length === 0, `${model.length} requests`)
  if (!isBaseline) await checkContentSecurityPolicy(page, check)
  await page.close()
}

export async function runOffline({ context, net, server, check }) {
  console.log('\nphase 3: offline (server stopped and browser set offline)')
  await server.stop()
  await context.setOffline(true)
  net.setPhase('offline')
  const page = await context.newPage()
  await openApp(page, server.url)
  const loadMs = await loadModel(page)
  const text = await redact(page, SAMPLE_PII.slice(0, 2).join(' met '))
  check('offline: page, worker and model load, and redaction works', text.includes('[PERSON_1]'), `${(loadMs / 1000).toFixed(1)} s`)
  const offline = net.inPhase('offline')
  check('offline: every request was answered, none failed', offline.every((entry) => !entry.failure && (entry.status ?? 200) < 400), offline.filter((entry) => entry.failure).map((entry) => entry.url).join(' | '))
  check('offline: the only host is the app itself (plus the in-memory blob: wrapper)', offline.every((entry) => entry.host === new URL(server.url).host || entry.host === 'blob:'), [...new Set(offline.map((entry) => entry.host))].join(', '))
  const probe = await page.evaluate((url) => fetch(url).then(() => 'reached', () => 'blocked'), PROBE_URL)
  check('offline: the browser really is offline', probe === 'blocked', probe)
  await page.close()
}
