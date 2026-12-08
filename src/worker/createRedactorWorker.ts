import redactorWorkerUrl from './redactor.worker.ts?worker&url'

// Starts the worker through a one-line wrapper made in memory:
//
//   import "<address of the real worker file>"
//
// The wrapper exists for the Content Security Policy. A policy delivered in a
// <meta> tag covers the page only, and a worker started straight from a file
// gets its policy from that file's HTTP headers, so it would be free to contact
// any site, and the worker is the part that handles the text. A worker started
// from a blob: URL inherits the page's policy instead (checked with
// e2e/run.mjs, which asks the worker to reach another site and expects a refusal).
// The price is `blob:` in the policy's worker-src.
export function createRedactorWorker(): Worker {
  const realWorker = new URL(redactorWorkerUrl, import.meta.url).href
  const wrapper = URL.createObjectURL(new Blob([`import ${JSON.stringify(realWorker)};`], { type: 'text/javascript' }))
  const worker = new Worker(wrapper, { type: 'module' })
  // The worker's first message proves it has fetched the wrapper, so the URL can go.
  worker.addEventListener('message', () => URL.revokeObjectURL(wrapper), { once: true })
  return worker
}
