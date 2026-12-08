import type { WorkerStatus } from '../hooks/useRedactorWorker'
import { formatBytes, type LoadProgressState } from '../model/loadProgress'
import { StepHeading } from './StepHeading'
import { alertClass, cardClass, primaryButtonClass } from './styles'

export type ModelState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'loaded'; loadMs: number }
  | { kind: 'error'; message: string }

interface Props {
  workerStatus: WorkerStatus
  model: ModelState
  progress: LoadProgressState
  onLoad: () => void
}

export function ModelLoader({ workerStatus, model, progress, onLoad }: Props) {
  return (
    <section aria-labelledby="model-heading" className={`${cardClass} flex flex-col gap-3`}>
      <StepHeading id="model-heading" step={1}>
        Load the model
      </StepHeading>
      <ModelBody workerStatus={workerStatus} model={model} progress={progress} onLoad={onLoad} />
    </section>
  )
}

function ModelBody({ workerStatus, model, progress, onLoad }: Props) {
  // A crashed worker also fails the load that was waiting on it. Showing both
  // would say the same thing twice, and the worker message is the real cause.
  if (workerStatus.kind === 'failed') {
    return (
      <div role="alert" className={alertClass}>
        <p>
          <strong>The background worker stopped:</strong> {workerStatus.message}
        </p>
        <button type="button" onClick={() => window.location.reload()} className={`${primaryButtonClass} mt-3`}>
          Reload the page
        </button>
      </div>
    )
  }

  if (model.kind === 'loading') return <ProgressBar progress={progress} />

  if (model.kind === 'loaded') {
    return (
      <p className="text-ok">
        <span aria-hidden="true">✓ </span>
        <strong>Model ready</strong>, loaded in {(model.loadMs / 1000).toFixed(1)} s. It runs in this tab; nothing is
        sent anywhere.
      </p>
    )
  }

  const canLoad = workerStatus.kind === 'ready'
  return (
    <>
      <p className="max-w-prose text-ink-soft">
        The model is about 110 MB. It is downloaded once from Hugging Face, kept by your browser, and loads from there
        next time, even with no network.
      </p>
      {model.kind === 'error' && (
        <p role="alert" className={alertClass}>
          <strong>Could not load the model:</strong> {model.message}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onLoad} disabled={!canLoad} className={primaryButtonClass}>
          {model.kind === 'error' ? 'Try again' : 'Load model'}
        </button>
        {!canLoad && <span className="text-sm text-ink-soft">Starting the background worker…</span>}
      </div>
    </>
  )
}

function ProgressBar({ progress }: { progress: LoadProgressState }) {
  const percent = Math.round(progress.percent)
  return (
    <div>
      <p className="mb-2">
        <strong>Loading the model…</strong> <span className="tabular-nums">{percent}%</span>
      </p>
      <div
        role="progressbar"
        aria-label="Model download"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-4 w-full overflow-hidden border-2 border-ink bg-paper"
      >
        <div className="h-full origin-left bg-signal" style={{ transform: `scaleX(${progress.percent / 100})` }} />
      </div>
      <p className="mt-2 break-all font-mono text-xs text-ink-soft">
        {formatBytes(progress.loaded)} of {formatBytes(progress.total)} · {progress.currentFile ?? 'starting…'}
      </p>
    </div>
  )
}
