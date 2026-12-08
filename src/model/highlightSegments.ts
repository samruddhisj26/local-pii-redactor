import type { Span } from '../pipeline/span.ts'

/** A piece of the text: plain (`span` is null) or covered by a detected span. */
export interface Segment {
  text: string
  span: Span | null
}

/**
 * Cuts `text` into plain and highlighted pieces for display. The spans must
 * be sorted and without overlaps (what mergeSpans returns). The pieces joined
 * together are exactly `text`.
 */
export function buildSegments(text: string, spans: readonly Span[]): Segment[] {
  const segments: Segment[] = []
  let position = 0
  for (const span of spans) {
    if (span.start > position) segments.push({ text: text.slice(position, span.start), span: null })
    segments.push({ text: text.slice(span.start, span.end), span })
    position = span.end
  }
  if (position < text.length) segments.push({ text: text.slice(position), span: null })
  return segments
}
