import type { Span, SpanType } from '../pipeline/span.ts'

/**
 * Test helper: builds spans by finding each listed string in `text`, searching
 * forward from the end of the previous one. So listing "Ann" twice marks its
 * first two occurrences, in order.
 */
export function spansFor(text: string, wanted: readonly (readonly [string, SpanType])[]): Span[] {
  let from = 0
  return wanted.map(([surface, type]) => {
    const start = text.indexOf(surface, from)
    if (start === -1) throw new Error(`"${surface}" not found after offset ${from}`)
    from = start + surface.length
    return { start, end: from, type, source: 'ner', score: 1 }
  })
}
