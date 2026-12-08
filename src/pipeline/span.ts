// Imports inside src/pipeline end in ".ts" on purpose: the Node script
// scripts/run-pipeline-node.mjs loads these files directly, and Node needs the
// extension. Vite and tsc (allowImportingTsExtensions) accept it too.

export type SpanType =
  | 'PERSON'
  | 'ORG'
  | 'LOCATION'
  | 'MISC'
  | 'EMAIL'
  | 'PHONE'
  | 'IP_ADDRESS'
  | 'API_KEY'
  | 'CREDIT_CARD'

export type SpanSource = 'regex' | 'ner'

/**
 * One detected piece of text.
 *
 * `start` and `end` are character offsets into the ORIGINAL text (UTF-16 code
 * units, like String.slice), and `end` is exclusive. The rule everything else
 * relies on: `text.slice(start, end)` is exactly the detected string.
 */
export interface Span {
  start: number
  end: number
  type: SpanType
  source: SpanSource
  score: number // 0 to 1; regex spans are rule matches, so they score 1
}

/** A copy of the span moved by `offset` characters (used for a chunk's start). */
export function shiftSpan(span: Span, offset: number): Span {
  return { ...span, start: span.start + offset, end: span.end + offset }
}
