// What a person does on the page, as small functions. They only use what the
// person sees (roles, labels, visible text) so a restyle does not break them.

export const MODEL_TIMEOUT_MS = 10 * 60 * 1000

// Everything personal in the sample text and in the texts below is made up.
export const SAMPLE_PII = ['Maria Okafor', 'Daniel Reyes', 'maria.okafor@acme-corp.example', '+351 912 345 678', '192.168.10.24', '4111 1111 1111 1111', 'sk-proj-AbCdEfGh1234567890AbCdEfGh12']
// A request the test makes on purpose, to see whether the browser lets it out.
export const PROBE_URL = 'https://huggingface.co/probe-from-e2e-test'
// Not an allowed host: used to see that the browser refuses to contact it.
export const OTHER_SITE_URL = 'https://example.com/csp-probe'
export const SECOND_TEXT_PII = ['Priya Raman']
export const SECOND_TEXT = 'Thanks again, Maria Okafor. Please tell Priya Raman that Maria Okafor will call from +351 912 345 678.'
export const PLACEHOLDER_TEXT =
  'Dear [PERSON_1], [PERSON_2] wrote to [EMAIL_1]. Ask [PERSON_77] about it.'

export async function openApp(page, url) {
  await page.goto(url)
  await waitForWorker(page)
}

/** The Load model button is disabled until the worker has said it is ready. */
export const waitForWorker = (page) =>
  page.getByRole('button', { name: 'Load model' }).and(page.locator(':enabled')).waitFor()

/** Clicks "Load model" and waits until it says it is loaded. Returns how long that took. */
export async function loadModel(page) {
  const started = Date.now()
  await page.getByRole('button', { name: 'Load model' }).click()
  await page.getByText(/Model ready/).waitFor({ timeout: MODEL_TIMEOUT_MS })
  return Date.now() - started
}

export async function redact(page, text) {
  await page.getByRole('tab', { name: 'Redact' }).click()
  await page.locator('#input-text').fill(text)
  await page.getByRole('button', { name: 'Find PII' }).click()
  await page.getByText('Reading your text…').waitFor({ state: 'hidden', timeout: 60_000 })
  await page.locator('#redacted-text').waitFor()
  return page.locator('#redacted-text').inputValue()
}

export async function deanonymize(page, text) {
  await page.getByRole('tab', { name: 'De-anonymize' }).click()
  await page.locator('#pasted-text').fill(text)
  return {
    restored: await page.locator('#restored-text').inputValue(),
    summary: await page.getByText(/placeholders? replaced/).innerText(),
    unknown: await page.getByText('Not in this session').locator('..').locator('li').allInnerTexts(),
  }
}

const mappingRegion = (page) => page.getByRole('region', { name: 'Session mapping' })

export async function mappingCount(page) {
  const text = await mappingRegion(page).getByText(/in this session/).innerText()
  return Number(/(\d+)/.exec(text)[1])
}

export async function toggleMapping(page) {
  const button = mappingRegion(page).getByRole('button', { name: /(Show|Hide) mapping/ })
  await button.click()
  const table = mappingRegion(page).getByRole('table')
  return { tableVisible: await table.isVisible(), rows: await table.locator('tbody tr').allInnerTexts().catch(() => []) }
}

export const clearSession = (page) => mappingRegion(page).getByRole('button', { name: 'Clear session' }).click()

/**
 * Looks everywhere a page could keep something: web storage, IndexedDB,
 * cookies, the URL, and the names of the Cache Storage entries. Cache Storage
 * is allowed to hold the model, the runtime and the app files, but never text.
 */
export async function inspectStorage(page, context) {
  const inPage = await page.evaluate(async () => {
    const cacheKeys = []
    for (const name of await caches.keys()) {
      const cache = await caches.open(name)
      for (const request of await cache.keys()) cacheKeys.push({ cache: name, url: request.url })
    }
    return {
      localStorage: { ...localStorage },
      sessionStorage: { ...sessionStorage },
      indexedDb: (await indexedDB.databases()).map((db) => db.name),
      documentCookie: document.cookie,
      href: location.href,
      cacheKeys,
    }
  })
  return { ...inPage, cookies: await context.cookies() }
}
