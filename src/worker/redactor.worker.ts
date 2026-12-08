import { env, pipeline, type ProgressInfo } from '@huggingface/transformers'
// `?url` makes Vite copy these two files from the installed onnxruntime-web
// into the build and give back their address. Taking them from the same
// package the library uses is what keeps the runtime version matched.
import ortLoaderUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'
import { MODEL_DEVICE, MODEL_DTYPE, MODEL_ID } from '../model/modelConfig'
import { detectPii } from '../pipeline/detect.ts'
import { makeDetectDeps } from '../pipeline/modelDeps.ts'
import type { Aggregation, DetectResponse, NerResponse, WorkerRequest, WorkerToPageMessage } from './protocol'

// By default the library fetches both runtime files from cdn.jsdelivr.net. Point
// it at our own copies instead, so no request leaves for a third party.
// useWasmCache is turned off because it re-serves the loader as a blob: URL,
// which would need `blob:` in the Content Security Policy; the service worker
// (and the HTTP cache in dev) already keep these files.
env.backends.onnx.wasm!.wasmPaths = {
  mjs: new URL(ortLoaderUrl, import.meta.url).href,
  wasm: new URL(ortWasmUrl, import.meta.url).href,
}
env.useWasmCache = false

function post(message: WorkerToPageMessage) {
  self.postMessage(message)
}

function createClassifier(onProgress: (info: ProgressInfo) => void) {
  return pipeline('token-classification', MODEL_ID, {
    dtype: MODEL_DTYPE,
    device: MODEL_DEVICE,
    progress_callback: onProgress,
  })
}
type Classifier = Awaited<ReturnType<typeof createClassifier>>

// Worker lifecycle: the pipeline is created lazily and at most once at a time.
// The PROMISE is cached, not the finished pipeline, so two requests that
// arrive while the first download is still running share one load instead of
// starting two. Progress is an event stream for the whole page, so it is
// posted without an id rather than answered to one request.
let classifierPromise: Promise<Classifier> | null = null

function getClassifier(): Promise<Classifier> {
  if (!classifierPromise) {
    classifierPromise = createClassifier((info) => post({ type: 'progress', info })).catch((error) => {
      // Forget a failed load, otherwise every later request would get the
      // same rejected promise and "Retry" could never work.
      classifierPromise = null
      throw error
    })
  }
  return classifierPromise
}

async function runNer(
  id: number,
  text: string,
  aggregation: Aggregation,
): Promise<NerResponse> {
  const classifier = await getClassifier()
  const start = performance.now()
  // Fields are copied one by one on purpose: the library's types promise
  // optional start/end offsets that its code never sets (see research notes).
  if (aggregation === 'none') {
    const tokens = await classifier(text, { aggregation_strategy: 'none' })
    const inferenceMs = performance.now() - start
    const entities = tokens.map(({ entity, score, index, word }) => ({ entity, score, index, word }))
    return { id, type: 'ner-result', aggregation, inferenceMs, entities }
  }
  const groups = await classifier(text, { aggregation_strategy: 'simple' })
  const inferenceMs = performance.now() - start
  const entities = groups.map(({ entity_group, score, word }) => ({ entity_group, score, word }))
  return { id, type: 'ner-result', aggregation, inferenceMs, entities }
}

async function runDetect(id: number, text: string): Promise<DetectResponse> {
  const classifier = await getClassifier()
  const result = await detectPii(text, makeDetectDeps(classifier))
  return { id, type: 'detect-result', ...result }
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data
  try {
    switch (request.type) {
      case 'load-model': {
        const start = performance.now()
        await getClassifier()
        post({
          id: request.id,
          type: 'model-ready',
          loadMs: performance.now() - start,
          libraryVersion: env.version,
        })
        break
      }
      case 'ner':
        post(await runNer(request.id, request.text, request.aggregation))
        break
      case 'detect':
        post(await runDetect(request.id, request.text))
        break
    }
  } catch (error) {
    // An exception thrown here would only reach the page's generic
    // worker.onerror (with no request id), leaving that request pending
    // forever. Catch it and answer the specific request instead.
    post({
      id: request.id,
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    })
  }
}

// Posted last, after onmessage is assigned, so "ready" means the worker
// can really handle requests (not just that its script was fetched).
post({ type: 'ready' })
