import type { SpanType } from '../pipeline/span.ts'

// A Record (not an array) so the compiler complains if a SpanType is missing here.
const PLACEHOLDER_TYPES: Record<SpanType, true> = {
  PERSON: true,
  ORG: true,
  LOCATION: true,
  MISC: true,
  EMAIL: true,
  PHONE: true,
  IP_ADDRESS: true,
  API_KEY: true,
  CREDIT_CARD: true,
}

const TYPE_ALTERNATION = Object.keys(PLACEHOLDER_TYPES).join('|')

export function formatPlaceholder(type: SpanType, number: number): string {
  return `[${type}_${number}]`
}

/**
 * A new global regex each call (a shared one would carry `lastIndex` between
 * uses). Matches the shape [TYPE_number] for the nine types only; whether a
 * match is a placeholder of THIS session is a separate question.
 */
export function placeholderPattern(): RegExp {
  return new RegExp(`\\[(?:${TYPE_ALTERNATION})_\\d+\\]`, 'g')
}

export function findPlaceholderShapes(text: string): string[] {
  return text.match(placeholderPattern()) ?? []
}
