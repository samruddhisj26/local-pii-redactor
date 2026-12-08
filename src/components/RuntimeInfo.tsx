import type { OfflineCopyStatus } from '../hooks/useOfflineCopy'
import { MODEL_DEVICE, MODEL_DTYPE, MODEL_ID } from '../model/modelConfig'

interface Props {
  // Known only after the first load: it is read from the library inside the
  // worker, so the page does not have to bundle the library itself.
  libraryVersion: string | null
  offlineCopy: OfflineCopyStatus
}

const OFFLINE_COPY_TEXT: Record<OfflineCopyStatus, string> = {
  'not-available': 'not available (development build, or no service worker support)',
  preparing: 'being saved…',
  ready: 'saved, so the page reloads without a network',
  failed: 'could not be saved (see the browser console)',
}

export function RuntimeInfo({ libraryVersion, offlineCopy }: Props) {
  // Without COOP/COEP headers WASM runs single-threaded. The dev server and
  // `vite preview` send none, so expect "no" here for now.
  const isolated = window.crossOriginIsolated
  const rows: [string, string][] = [
    ['library', `transformers.js ${libraryVersion ?? '(shown after the model loads)'}`],
    ['model', `${MODEL_ID}, ${MODEL_DTYPE}`],
    ['device', `${MODEL_DEVICE} (requested)`],
    ['cross-origin isolated', isolated ? 'yes' : 'no, so WASM runs on one thread'],
    ['offline copy of the app', OFFLINE_COPY_TEXT[offlineCopy]],
  ]
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-xs">
      {rows.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-ink-soft">{name}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
