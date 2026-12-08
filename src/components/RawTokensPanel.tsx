import { useRef, useState } from 'react'
import { toRow } from '../model/entityRows'
import type { Aggregation, NerResponse } from '../worker/protocol'
import { alertClass, primaryButtonClass, tableClass } from './styles'

type Outcome =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'done'; reply: NerResponse }
  | { kind: 'error'; message: string }

const AGGREGATION_LABELS: Record<Aggregation, string> = {
  none: 'Raw tokens',
  simple: 'Grouped (simple)',
}

interface Props {
  text: string
  isModelLoaded: boolean
  findEntities: (text: string, aggregation: Aggregation) => Promise<NerResponse>
}

// The phase 2 view: what the model says token by token, for the text in the
// box above. It sends the whole text in one go, so text past the model's 512
// tokens is cut off here; "Find PII" splits long text into chunks instead.
export function RawTokensPanel({ text, isModelLoaded, findEntities }: Props) {
  const [aggregation, setAggregation] = useState<Aggregation>('none')
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' })

  // Each run takes a ticket. A reply is shown only if its ticket is still the
  // newest, so a slow older reply cannot overwrite a newer result.
  const latestTicket = useRef(0)

  const run = async () => {
    const ticket = ++latestTicket.current
    setOutcome({ kind: 'running' })
    try {
      const reply = await findEntities(text, aggregation)
      if (ticket === latestTicket.current) setOutcome({ kind: 'done', reply })
    } catch (error) {
      if (ticket === latestTicket.current) {
        setOutcome({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
      }
    }
  }

  const canRun = isModelLoaded && text.trim() !== '' && outcome.kind !== 'running'

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="button" onClick={run} disabled={!canRun} className={primaryButtonClass}>
          Show tokens
        </button>
        <fieldset className="flex items-center gap-4">
          <legend className="sr-only">Output form</legend>
          {(Object.keys(AGGREGATION_LABELS) as Aggregation[]).map((value) => (
            <label key={value} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="aggregation"
                value={value}
                checked={aggregation === value}
                onChange={() => setAggregation(value)}
                className="accent-signal"
              />
              {AGGREGATION_LABELS[value]}
            </label>
          ))}
        </fieldset>
        {!isModelLoaded && <span className="text-sm text-ink-soft">Load the model first.</span>}
      </div>

      <div>
        {outcome.kind === 'running' && <p role="status">Running…</p>}
        {outcome.kind === 'error' && (
          <p role="alert" className={alertClass}>
            <strong>Error:</strong> {outcome.message}
          </p>
        )}
        {outcome.kind === 'done' && <ResultTable reply={outcome.reply} />}
      </div>
    </div>
  )
}

function ResultTable({ reply }: { reply: NerResponse }) {
  // Built from the reply's own `aggregation`, not the current switch, so the
  // table always matches the data even if the switch was flipped after the run.
  const rows = reply.entities.map(toRow)
  const isRaw = reply.aggregation === 'none'

  return (
    <div className="flex flex-col gap-2">
      <p className="font-mono text-xs text-ink-soft">
        {AGGREGATION_LABELS[reply.aggregation]} · {rows.length} {rows.length === 1 ? 'row' : 'rows'} · inference{' '}
        {reply.inferenceMs.toFixed(0)} ms
      </p>
      {rows.length === 0 ? (
        <p className="text-ink-soft">The model labelled every token as outside an entity (O).</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr className="border-b-2 border-ink">
                <th className="py-1 pr-4">{isRaw ? 'Token' : 'Word'}</th>
                <th className="py-1 pr-4">Label</th>
                <th className="py-1 pr-4">Score</th>
                {isRaw && <th className="py-1">Index</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, position) => (
                <tr key={position} className="border-b border-rule">
                  <td className="py-1 pr-4">{row.text}</td>
                  <td className="py-1 pr-4">{row.label}</td>
                  <td className="py-1 pr-4 tabular-nums">{row.score.toFixed(4)}</td>
                  {isRaw && <td className="py-1 tabular-nums">{row.index}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
