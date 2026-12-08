import type { SpanType } from '../pipeline/span.ts'
import { formatPlaceholder } from './placeholder.ts'

/**
 * The mapping between placeholders and the text they stand for. An immutable
 * value: every function here returns a new session and leaves its input alone.
 * It holds personal data, so it only ever lives in memory.
 */
export interface Session {
  /** entity key (see entityKey) -> its placeholder */
  readonly placeholderByEntity: Readonly<Record<string, string>>
  /** placeholder -> the first surface form seen for that entity */
  readonly originalByPlaceholder: Readonly<Record<string, string>>
  /** highest number handed out so far, per type */
  readonly counters: Readonly<Partial<Record<SpanType, number>>>
  /** placeholder-shaped text seen in an input; these numbers are never handed out (collision rule) */
  readonly reservedPlaceholders: Readonly<Record<string, true>>
}

export function emptySession(): Session {
  return { placeholderByEntity: {}, originalByPlaceholder: {}, counters: {}, reservedPlaceholders: {} }
}

/**
 * Two surface forms are the same entity when they have the same type and the
 * same text after trimming, collapsing inner whitespace and lower-casing.
 * API keys are the exception: they are case sensitive, so two keys that differ
 * only in case stay two entities instead of one being restored as the other.
 */
export function entityKey(type: SpanType, text: string): string {
  const collapsed = text.trim().replace(/\s+/g, ' ')
  return `${type}|${type === 'API_KEY' ? collapsed : collapsed.toLowerCase()}`
}

export interface Assigner {
  /** The placeholder for this entity, creating one the first time it is seen. */
  assign(type: SpanType, original: string): string
  /** The resulting session. Call once, after the last assign. */
  finish(): Session
}

/**
 * Hands out placeholders for one redaction. `literals` are the placeholder-shaped
 * texts found in the input. The mapping is built in local copies and turned into
 * a Session once by finish(), so a redaction costs one pass however many
 * entities it has, and the session passed in is never modified.
 *
 * Collision rule: a literal's number is reserved, and an entity whose existing
 * placeholder is written literally in the input gets a fresh number instead, so
 * no placeholder we create equals text that was already there. The old
 * placeholder stays in the mapping, so earlier redacted text still restores.
 */
export function startAssigning(session: Session, literals: readonly string[]): Assigner {
  const placeholderByEntity = { ...session.placeholderByEntity }
  const originalByPlaceholder = { ...session.originalByPlaceholder }
  const counters = { ...session.counters }
  const reservedPlaceholders = { ...session.reservedPlaceholders }
  for (const shape of literals) reservedPlaceholders[shape] = true
  const literalSet = new Set(literals)

  return {
    assign(type, original) {
      const key = entityKey(type, original)
      const known = placeholderByEntity[key]
      if (known !== undefined && !literalSet.has(known)) return known

      let number = (counters[type] ?? 0) + 1
      while (formatPlaceholder(type, number) in reservedPlaceholders) number++
      const placeholder = formatPlaceholder(type, number)

      placeholderByEntity[key] = placeholder
      originalByPlaceholder[placeholder] = known === undefined ? original : originalByPlaceholder[known]
      counters[type] = number
      return placeholder
    },
    finish: () => ({ placeholderByEntity, originalByPlaceholder, counters, reservedPlaceholders }),
  }
}
