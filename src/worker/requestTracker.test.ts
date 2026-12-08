import { describe, expect, it } from 'vitest'
import type { NerResponse, WorkerReply } from './protocol'
import { RequestTracker } from './requestTracker'

// The tracker never looks inside a reply, so the entity count is just a
// marker that lets each test tell its replies apart.
const replyFor = (id: number, entityCount: number): NerResponse => ({
  id,
  type: 'ner-result',
  aggregation: 'simple',
  inferenceMs: 1,
  entities: Array.from({ length: entityCount }, () => ({ entity_group: 'PER', score: 1, word: 'x' })),
})
const entityCountOf = (reply: WorkerReply) => (reply.type === 'ner-result' ? reply.entities.length : -1)

describe('RequestTracker', () => {
  it('hands out distinct ids', () => {
    const tracker = new RequestTracker()
    const a = tracker.register()
    const b = tracker.register()
    expect(a.id).not.toBe(b.id)
  })

  it('settles the matching request even when replies arrive out of order', async () => {
    const tracker = new RequestTracker()
    const first = tracker.register()
    const second = tracker.register()

    tracker.handleResponse(replyFor(second.id, 2))
    tracker.handleResponse(replyFor(first.id, 1))

    expect(entityCountOf(await first.promise)).toBe(1)
    expect(entityCountOf(await second.promise)).toBe(2)
  })

  it('ignores a response with an unknown id', async () => {
    const tracker = new RequestTracker()
    const request = tracker.register()

    expect(() =>
      tracker.handleResponse(replyFor(999, 0)),
    ).not.toThrow()

    // The real request is still pending and can still be settled.
    tracker.handleResponse(replyFor(request.id, 5))
    expect(entityCountOf(await request.promise)).toBe(5)
  })

  it('ignores a second response for an id that is already settled', async () => {
    const tracker = new RequestTracker()
    const request = tracker.register()
    tracker.handleResponse(replyFor(request.id, 1))
    tracker.handleResponse({ id: request.id, type: 'error', message: 'late' })
    expect(entityCountOf(await request.promise)).toBe(1)
  })

  it('rejects the request when an error response arrives', async () => {
    const tracker = new RequestTracker()
    const request = tracker.register()
    tracker.handleResponse({ id: request.id, type: 'error', message: 'boom' })
    await expect(request.promise).rejects.toThrow('boom')
  })

  it('rejects everything still pending on teardown, and only those', async () => {
    const tracker = new RequestTracker()
    const settled = tracker.register()
    const pendingA = tracker.register()
    const pendingB = tracker.register()
    tracker.handleResponse(replyFor(settled.id, 1))

    tracker.rejectAll(new Error('worker stopped'))

    await expect(pendingA.promise).rejects.toThrow('worker stopped')
    await expect(pendingB.promise).rejects.toThrow('worker stopped')
    expect(entityCountOf(await settled.promise)).toBe(1)
  })
})

describe('RequestTracker with a model-ready reply', () => {
  it('resolves a load request with the model-ready reply', async () => {
    const tracker = new RequestTracker()
    const request = tracker.register()
    tracker.handleResponse({ id: request.id, type: 'model-ready', loadMs: 5, libraryVersion: '4.3.2' })
    expect(await request.promise).toMatchObject({ type: 'model-ready', loadMs: 5 })
  })
})
