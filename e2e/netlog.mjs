// Records every network request the browser makes while a scenario runs.
// Listening on the BrowserContext (not the page) is what makes requests from
// the Web Worker and the service worker show up: the model download is made by
// the worker, so a page-level listener would miss exactly the interesting ones.

export function recordNetwork(context) {
  const entries = []
  const byRequest = new Map()
  let phase = 'start'

  context.on('request', (request) => {
    const entry = {
      phase,
      method: request.method(),
      url: request.url(),
      host: hostOf(request.url()),
      type: request.resourceType(),
      body: (request.postData() ?? '').slice(0, 2000),
      status: null,
      fromServiceWorker: false,
      failure: null,
    }
    entries.push(entry)
    byRequest.set(request, entry)
  })
  context.on('response', (response) => {
    const entry = byRequest.get(response.request())
    if (!entry) return
    entry.status = response.status()
    entry.fromServiceWorker = response.fromServiceWorker()
  })
  context.on('requestfailed', (request) => {
    const entry = byRequest.get(request)
    if (entry) entry.failure = request.failure()?.errorText ?? 'failed'
  })

  return {
    entries,
    setPhase: (name) => {
      phase = name
    },
    inPhase: (name) => entries.filter((entry) => entry.phase === name),
  }
}

function hostOf(url) {
  try {
    return new URL(url).host || url.split(':')[0] + ':'
  } catch {
    return url
  }
}

/** One line per host: how many requests, how many failed. data: and blob: URLs never leave the browser. */
export function summariseByHost(entries) {
  const hosts = new Map()
  for (const entry of entries) {
    const row = hosts.get(entry.host) ?? { requests: 0, failed: 0, fromServiceWorker: 0 }
    row.requests += 1
    if (entry.failure) row.failed += 1
    if (entry.fromServiceWorker) row.fromServiceWorker += 1
    hosts.set(entry.host, row)
  }
  return [...hosts].map(([host, row]) => ({ host, ...row }))
}

export function formatHostTable(entries) {
  const rows = summariseByHost(entries)
  if (rows.length === 0) return '    (no requests)'
  return rows
    .map(
      (row) =>
        `    ${row.host.padEnd(44)} ${String(row.requests).padStart(4)} requests` +
        (row.failed ? `, ${row.failed} failed` : '') +
        (row.fromServiceWorker ? `, ${row.fromServiceWorker} answered by the service worker` : ''),
    )
    .join('\n')
}

/** Requests whose URL or body contains any of the given strings (also checked URL-decoded). */
export function requestsContaining(entries, needles) {
  return entries.filter((entry) => {
    const haystack = `${entry.url}\n${safeDecode(entry.url)}\n${entry.body}`.toLowerCase()
    return needles.some((needle) => haystack.includes(needle.toLowerCase()))
  })
}

function safeDecode(text) {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
