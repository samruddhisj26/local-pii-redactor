import type { Span } from '../pipeline/span.ts'
import { findPlaceholderShapes } from './placeholder.ts'
import { startAssigning, type Session } from './session.ts'

/** Where one placeholder sits in the redacted text, and the exact text it replaced. */
export interface Replacement {
  start: number
  end: number // exclusive, offsets into redactedText
  original: string
}

export interface Redaction {
  redactedText: string
  session: Session
  /**
   * What each placeholder in THIS redaction replaced, surface form included.
   * The session keeps only the first surface form per entity ("ANN" and "Ann"
   * share a placeholder), so this list is what makes undoing one redaction exact.
   */
  replacements: Replacement[]
}

/**
 * Replaces every span with its placeholder in one left-to-right pass over the
 * span offsets. No search-and-replace by string: only the marked ranges change.
 *
 * Collision rule: placeholder-shaped text already in `text` (for example a
 * document about redaction that contains "[PERSON_1]", or output pasted back)
 * is left alone, and its number is reserved: new entities of that type skip it,
 * and an entity already mapped to that very placeholder gets a fresh one (see
 * startAssigning). So no placeholder this function creates equals text that was
 * already there. restoreExact leaves such text alone; restore(text, session)
 * cannot tell it from an issued placeholder, so it still restores it.
 */
export function redact(text: string, spans: readonly Span[], session: Session): Redaction {
  assertSortedAndInside(text, spans)

  const assigner = startAssigning(session, findPlaceholderShapes(text))
  const pieces: string[] = []
  const replacements: Replacement[] = []
  let cursor = 0 // next unread character of `text`
  let outputLength = 0

  for (const span of spans) {
    const original = text.slice(span.start, span.end)
    const placeholder = assigner.assign(span.type, original)

    const untouched = text.slice(cursor, span.start)
    outputLength += untouched.length
    replacements.push({ start: outputLength, end: outputLength + placeholder.length, original })
    outputLength += placeholder.length

    pieces.push(untouched, placeholder)
    cursor = span.end
  }
  pieces.push(text.slice(cursor))

  return { redactedText: pieces.join(''), session: assigner.finish(), replacements }
}

function assertSortedAndInside(text: string, spans: readonly Span[]): void {
  let previousEnd = 0
  for (const span of spans) {
    const valid =
      Number.isInteger(span.start) &&
      Number.isInteger(span.end) &&
      span.start >= previousEnd &&
      span.end > span.start &&
      span.end <= text.length &&
      !splitsSurrogatePair(text, span.start) &&
      !splitsSurrogatePair(text, span.end)
    if (!valid) {
      throw new RangeError(
        `Spans must be whole-number offsets, non-empty, sorted, non-overlapping, inside the text and not inside a surrogate pair; got ${span.start}-${span.end} after ${previousEnd}.`,
      )
    }
    previousEnd = span.end
  }
}

/** True when `index` falls between the two halves of one character outside the basic plane (an emoji, say). */
function splitsSurrogatePair(text: string, index: number): boolean {
  const before = text.charCodeAt(index - 1)
  const after = text.charCodeAt(index)
  return before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff
}
