import { useState } from 'react'
import { mappingRows } from '../model/mappingRows.ts'
import type { Session } from '../redaction/session.ts'
import { StepHeading } from './StepHeading'
import { buttonClass, cardClass, tableClass } from './styles'

interface Props {
  session: Session
  onClear: () => void
}

// The mapping is the sensitive part (it is the key back to the real data),
// so it stays hidden until asked for.
export function SessionPanel({ session, onClear }: Props) {
  const [isShown, setIsShown] = useState(false)
  const rows = mappingRows(session)
  const placeholderCount = Object.keys(session.originalByPlaceholder).length
  const hasSharedRows = rows.some((row) => row.placeholders.length > 1)

  return (
    <section aria-labelledby="session-heading" className={`${cardClass} flex flex-col gap-3`}>
      <StepHeading id="session-heading">Session mapping</StepHeading>
      <p className="max-w-prose text-sm text-ink-soft">
        The mapping that lets placeholders be restored lives only in this page's memory. Reloading forgets it, and
        nothing is stored or sent. Text already on the page stays after you clear the session, but its placeholders can
        no longer be restored.
      </p>
      <p>
        <strong className="tabular-nums">{placeholderCount}</strong>{' '}
        {placeholderCount === 1 ? 'placeholder' : 'placeholders'} in this session.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          aria-expanded={isShown}
          aria-controls="mapping-table"
          onClick={() => setIsShown((shown) => !shown)}
          className={buttonClass}
        >
          {isShown ? 'Hide mapping' : 'Show mapping'}
        </button>
        <button type="button" onClick={onClear} disabled={placeholderCount === 0} className={buttonClass}>
          Clear session
        </button>
      </div>
      <div id="mapping-table" hidden={!isShown}>
        {rows.length === 0 ? (
          <p className="text-ink-soft">Empty. Redact some text and its placeholders appear here.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr className="border-b-2 border-ink">
                    <th className="py-1 pr-4">Placeholder</th>
                    <th className="py-1">Original</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.placeholders[0]} className="border-b border-rule align-top">
                      <td className="py-1 pr-4">{row.placeholders.join(', ')}</td>
                      <td className="whitespace-pre-wrap break-all py-1">{row.original}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {hasSharedRows && (
              <p className="mt-2 text-sm text-ink-soft">
                A row with two placeholders is one entity. Text you pasted already contained its first placeholder, so
                it was given a new number; both still restore to the same original.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  )
}
