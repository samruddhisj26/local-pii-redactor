import { useEffect, useState } from 'react'
import { rejectIfInstallFails } from './installFailure'

export type OfflineCopyStatus = 'not-available' | 'preparing' | 'ready' | 'failed'

// Registers the service worker (build/service-worker.template.js) and reports
// whether it has finished keeping a copy of the app.
//
// Only in the production build. In dev, files change on every save and a
// cache-first worker would keep serving the old ones, so dev never registers
// one (and an old registration left on that address by a previous production
// run is not removed here: clear it in the browser's site data).
export function useOfflineCopy(): OfflineCopyStatus {
  const isSupported = import.meta.env.PROD && 'serviceWorker' in navigator
  const [status, setStatus] = useState<OfflineCopyStatus>(isSupported ? 'preparing' : 'not-available')

  useEffect(() => {
    if (!isSupported) return
    // `ready` resolves once a worker is ACTIVE, and a worker only becomes
    // active after its install step has cached every file. If that install
    // fails (a file could not be fetched) `ready` never settles, so the
    // installing worker is watched too. Only on the very first install: when
    // an older worker is already active, the offline copy exists and a failed
    // update does not change that.
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((registration) =>
        Promise.race([
          navigator.serviceWorker.ready,
          rejectIfInstallFails(registration.active ? null : registration.installing),
        ]),
      )
      .then(() => setStatus('ready'))
      .catch((error: unknown) => {
        console.error('Service worker registration failed:', error)
        setStatus('failed')
      })
  }, [isSupported])

  return status
}
