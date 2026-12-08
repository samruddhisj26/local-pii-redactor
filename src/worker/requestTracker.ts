import type { WorkerReply, WorkerResponse } from './protocol'

interface PendingRequest {
  resolve: (reply: WorkerReply) => void
  reject: (error: Error) => void
}

// Turns "post a message, get a message back sometime later" into promises.
// Pure logic with no Worker or DOM in it, so it can be unit tested.
export class RequestTracker {
  private nextId = 1
  private pending = new Map<number, PendingRequest>()

  /** Reserve an id. The caller posts the message, then awaits `promise`. */
  register(): { id: number; promise: Promise<WorkerReply> } {
    const id = this.nextId++
    const promise = new Promise<WorkerReply>((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
    })
    return { id, promise }
  }

  /** Settle whichever request this response belongs to. Unknown ids are ignored. */
  handleResponse(response: WorkerResponse): void {
    const request = this.pending.get(response.id)
    if (!request) return // already settled, or rejected by teardown
    this.pending.delete(response.id)

    if (response.type === 'error') {
      request.reject(new Error(response.message))
    } else {
      request.resolve(response)
    }
  }

  /** Called when the worker dies or is terminated: nothing will ever reply. */
  rejectAll(error: Error): void {
    const requests = [...this.pending.values()]
    this.pending.clear()
    for (const request of requests) request.reject(error)
  }
}
