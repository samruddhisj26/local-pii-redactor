import { buildSegments } from '../model/highlightSegments.ts'
import type { Span } from '../pipeline/span.ts'
import { SPAN_TYPE_STYLES } from './spanTypeStyles'

interface Props {
  text: string
  spans: readonly Span[]
}

// The tail is the last word, or only its last few characters when the word is
// long (an email, an API key): the tag stays with the tail, and the rest of a
// long word may still break across lines. "Daniel Reyes" -> "Daniel " + "Reyes".
const MAX_TAIL_LENGTH = 8
function splitTail(text: string) {
  const wordStart = text.search(/\S+$/)
  const cut = Math.max(wordStart, text.length - MAX_TAIL_LENGTH, 0)
  return { head: text.slice(0, cut), tail: text.slice(cut) }
}

// Everything is rendered as React text nodes. React escapes them, so text
// that looks like HTML shows up as text and never runs.
export function HighlightedText({ text, spans }: Props) {
  const segments = buildSegments(text, spans)
  return (
    <p className="whitespace-pre-wrap break-words border-2 border-ink bg-sheet p-3 font-mono text-sm leading-8">
      {segments.map((segment, position) => {
        if (!segment.span) return <span key={position}>{segment.text}</span>
        const style = SPAN_TYPE_STYLES[segment.span.type]
        const { head, tail } = splitTail(segment.text)
        return (
          <mark key={position} className={`${style.colorClass} px-0.5 text-ink`}>
            {head}
            {/* nowrap: the browser may not break between the tail and the tag. */}
            <span className="whitespace-nowrap">
              {tail}
              <span className="ml-1 inline-block select-none border leading-4 border-ink bg-paper px-1 align-middle font-sans text-[0.65rem] font-bold uppercase tracking-wide">
                {style.label}
              </span>
            </span>
          </mark>
        )
      })}
    </p>
  )
}
