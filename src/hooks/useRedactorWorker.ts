import { useCallback, useEffect, useRef, useState } from 'react'
import { initialLoadProgress, reduceLoadProgress, type LoadProgressState } from '../model/loadProgress'
import type {
  Aggregation,
  DetectResponse,
  ModelReadyResponse,
  NerResponse,
  WorkerReply,
  WorkerRequest,
  WorkerToPageMessage,
} from '../worker/protocol'
import { createRedactorWorker } from '../worker/createRedactorWorker'
import { RequestTracker } from '../worker/requestTracker'

// What the effect creates and the cleanup tears down, kept together so
// they are always replaced as a pair.
interface WorkerSession {
  worker: Worker
  tracker: RequestTracker
}

export type WorkerStatus = { kind: 'starting' } | { kind: 'ready' } | { kind: 'failed'; message: string }

export function useRedactorWorker() {
  const sessionRef = useRef<WorkerSession | null>(null)
  const [status, setStatus] = useState<WorkerStatus>({ kind: 'starting' })
  const [loadProgress, setLoadProgress] = useState<LoadProgressState>(initialLoadProgress)

  useEffect(() => {
    const worker = createRedactorWorker()
    const tracker = new RequestTracker()
    sessionRef.current = { worker, tracker }

    worker.onmessage = (event: MessageEvent<WorkerToPageMessage>) => {
      const message = event.data
      switch (message.type) {
        case 'ready':
          setStatus({ kind: 'ready' })
          break
        case 'progress':
          // An event, not a reply: it has no id and no request waits for it.
          setLoadProgress((previous) => reduceLoadProgress(previous, message.info))
          break
        default:
          tracker.handleResponse(message)
      }
    }
    // Fires when the worker script fails to load or throws outside a
    // handler. No reply is coming for anything in flight, so fail it all.
    // The worker may be half-dead, so end it and make the page say so
    // instead of leaving buttons disabled forever.
    worker.onerror = (event) => {
      const message = event.message || 'The worker crashed.'
      worker.terminate()
      sessionRef.current = null
      tracker.rejectAll(new Error(message))
      setStatus({ kind: 'failed', message })
    }

    // Under React Strict Mode (dev) this effect runs, cleans up, and runs
    // again. The first worker is terminated here and the second is a fresh
    // one with its own tracker, so nothing is shared between the two runs.
    // Handlers close over their own `tracker`, so a stale worker can never
    // settle the new worker's requests.
    return () => {
      worker.terminate()
      tracker.rejectAll(new Error('The worker was shut down.'))
      sessionRef.current = null
      setStatus({ kind: 'starting' })
    }
  }, [])

  const request = useCallback((build: (id: number) => WorkerRequest): Promise<WorkerReply> => {
    const session = sessionRef.current
    if (!session) return Promise.reject(new Error('The worker is not running.'))

    const { id, promise } = session.tracker.register()
    session.worker.postMessage(build(id))
    return promise
  }, [])

  const loadModel = useCallback(async (): Promise<ModelReadyResponse> => {
    setLoadProgress(initialLoadProgress)
    const reply = await request((id) => ({ id, type: 'load-model' }))
    if (reply.type !== 'model-ready') throw new Error(`Unexpected reply to load-model: ${reply.type}`)
    return reply
  }, [request])

  const findEntities = useCallback(
    async (text: string, aggregation: Aggregation): Promise<NerResponse> => {
      const reply = await request((id) => ({ id, type: 'ner', text, aggregation }))
      if (reply.type !== 'ner-result') throw new Error(`Unexpected reply to ner: ${reply.type}`)
      return reply
    },
    [request],
  )

  const detect = useCallback(
    async (text: string): Promise<DetectResponse> => {
      const reply = await request((id) => ({ id, type: 'detect', text }))
      if (reply.type !== 'detect-result') throw new Error(`Unexpected reply to detect: ${reply.type}`)
      return reply
    },
    [request],
  )

  return { status, loadProgress, loadModel, findEntities, detect }
}
