// The part of a ServiceWorker this file needs, so a test can pass a plain object.
export interface WatchedWorker {
  state: ServiceWorkerState
  addEventListener(type: 'statechange', listener: () => void): void
}

// Rejects if the worker's install fails (it turns "redundant"); never resolves
// otherwise. Race it against `navigator.serviceWorker.ready`, which does not
// settle at all after a failed install.
export function rejectIfInstallFails(worker: WatchedWorker | null): Promise<never> {
  return new Promise((_resolve, reject) => {
    if (!worker) return
    const check = () => {
      if (worker.state === 'redundant') reject(new Error('The service worker could not be installed.'))
    }
    worker.addEventListener('statechange', check)
    check()
  })
}
