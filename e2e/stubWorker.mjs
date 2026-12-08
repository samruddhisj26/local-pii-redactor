// A stand-in for the real worker, to put the page into states that are hard to
// reach otherwise: a download in progress, a crash, a request that never ends.
// It speaks the same messages as src/worker/protocol.ts. The page loads the
// real worker through a one-line wrapper that imports its file, so answering
// that file's address with this script is enough.

const SOURCE = `
const MODE = '__MODE__'
self.postMessage({ type: 'ready' })
self.onmessage = (event) => {
  const request = event.data
  if (request.type === 'load-model') {
    if (MODE === 'crash') throw new Error('Simulated crash while loading the model')
    if (MODE === 'loading') {
      self.postMessage({ type: 'progress', info: { status: 'progress', file: 'onnx/model_quantized.onnx', progress: 42, loaded: 45800000, total: 109000000, name: 'x' } })
      self.postMessage({ type: 'progress', info: { status: 'progress_total', progress: 42, loaded: 45800000, total: 109000000, name: 'x', files: {} } })
      return
    }
    self.postMessage({ id: request.id, type: 'model-ready', loadMs: 900, libraryVersion: 'stub' })
  }
  // 'hang': detect requests are never answered.
}
`

/** Serves the stub instead of the built worker. Needs a context made with serviceWorkers: 'block'. */
export async function useStubWorker(context, mode) {
  await context.route('**/assets/redactor.worker-*.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: SOURCE.replace('__MODE__', mode) }),
  )
}
