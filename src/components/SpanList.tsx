import type { Span } from '../pipeline/span.ts'
import { tableClass } from './styles'
import { SPAN_TYPE_STYLES } from './spanTypeStyles'

interface Props {
  text: string
  spans: readonly Span[]
}

export function SpanList({ text, spans }: Props) {
  if (spans.length === 0) return <p className="text-ink-soft">Nothing found.</p>

  return (
    <div className="overflow-x-auto">
      <table className={tableClass}>
        <thead>
          <tr className="border-b-2 border-ink">
            <th className="py-1 pr-4">Type</th>
            <th className="py-1 pr-4">Text</th>
            <th className="py-1 pr-4">Source</th>
            <th className="py-1 pr-4">Score</th>
            <th className="py-1">Offsets</th>
          </tr>
        </thead>
        <tbody>
          {spans.map((span) => {
            const style = SPAN_TYPE_STYLES[span.type]
            return (
              <tr key={`${span.start}-${span.end}`} className="border-b border-rule align-top">
                <td className="py-1 pr-4">
                  <span className={`${style.colorClass} px-1.5 py-0.5 font-sans text-xs font-bold uppercase tracking-wide`}>
                    {style.label}
                  </span>
                </td>
                <td className="whitespace-pre-wrap break-all py-1 pr-4">{text.slice(span.start, span.end)}</td>
                <td className="py-1 pr-4">{span.source}</td>
                <td className="py-1 pr-4 tabular-nums">{span.score.toFixed(3)}</td>
                <td className="py-1 tabular-nums">
                  {span.start}–{span.end}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
