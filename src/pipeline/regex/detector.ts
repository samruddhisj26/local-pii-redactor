import type { Span, SpanType } from '../span.ts'

/**
 * One regex detector: a name for the page and tests, and a function from text
 * to spans. Every pattern in this folder follows two rules so that a 100,000
 * character input cannot make it hang:
 *
 * - no quantified group that can match the same characters in two ways
 *   (that is what causes catastrophic backtracking), and every repeat that
 *   could grow with the input has an upper bound;
 * - a lookbehind such as (?<![A-Za-z0-9]) in front, so a match can only start
 *   at the beginning of a run of characters, never from every position
 *   inside it (which would make the scan quadratic).
 */
export interface Detector {
  name: string
  detect(text: string): Span[]
}

/** A rule match is exact, so it scores 1. */
export function regexSpan(start: number, end: number, type: SpanType): Span {
  return { start, end, type, source: 'regex', score: 1 }
}
