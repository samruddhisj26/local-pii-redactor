import { describe, expect, it } from 'vitest'
import { rejectIfInstallFails, type WatchedWorker } from './installFailure'

function fakeWorker(state: ServiceWorkerState) {
  let listener = () => {}
  const worker: WatchedWorker = { state, addEventListener: (_type, fn) => (listener = fn) }
  return { worker, setState: (next: ServiceWorkerState) => { worker.state = next; listener() } }
}

const settled = (promise: Promise<unknown>) =>
  Promise.race([promise.then(() => 'resolved', () => 'rejected'), Promise.resolve().then(() => 'pending')])

describe('rejectIfInstallFails', () => {
  it('rejects when the installing worker becomes redundant', async () => {
    const { worker, setState } = fakeWorker('installing')
    const result = rejectIfInstallFails(worker)
    setState('redundant')
    await expect(result).rejects.toThrow('could not be installed')
  })

  it('rejects at once for a worker that is already redundant', async () => {
    await expect(rejectIfInstallFails(fakeWorker('redundant').worker)).rejects.toThrow()
  })

  it('stays pending while the install succeeds', async () => {
    const { worker, setState } = fakeWorker('installing')
    const result = rejectIfInstallFails(worker)
    setState('installed')
    setState('activated')
    expect(await settled(result)).toBe('pending')
  })

  it('stays pending when there is no installing worker', async () => {
    expect(await settled(rejectIfInstallFails(null))).toBe('pending')
  })
})
