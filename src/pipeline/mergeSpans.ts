import type { Span, SpanSource } from './span.ts'

const SOURCE_RANK: Record<SpanSource, number> = { regex: 1, ner: 0 }

/**
 * Turns every span found by every detector into one sorted list with no
 * overlaps. Spans are ranked, and a span survives only if it does not overlap
 * a better one. The ranking, in order:
 *
 *   1. a regex span beats an NER span (an email address that contains a name
 *      or a company stays one EMAIL span)
 *   2. between spans of the same source, the longer one wins
 *   3. then the higher score
 *   4. then the earlier start
 *   5. anything still tied keeps its input order, so exact duplicates
 *      collapse into the first one
 *
 * Two spans overlap when they share at least one character. Spans that only
 * touch (one ends where the next starts) are both kept.
 *
 * It is greedy, so in a chain A-B-C where only neighbours overlap, the best
 * span (say B) is kept and both A and C are dropped, even though A and C do
 * not overlap each other. Empty spans are dropped. The input is not changed.
 */
export function mergeSpans(spans: readonly Span[]): Span[] {
  const ranked = spans.filter((span) => span.end > span.start).sort(compareRank)

  // `kept` stays sorted by start and free of overlaps, so a new span can only
  // collide with its two neighbours at the position where it would be inserted.
  const kept: Span[] = []
  for (const span of ranked) {
    const position = firstStartingAtOrAfter(kept, span.start)
    const before = kept[position - 1]
    const after = kept[position]
    if (before && before.end > span.start) continue
    if (after && after.start < span.end) continue
    kept.splice(position, 0, span)
  }
  return kept
}

/** Negative when `a` ranks better than `b`. */
function compareRank(a: Span, b: Span): number {
  return (
    SOURCE_RANK[b.source] - SOURCE_RANK[a.source] ||
    b.end - b.start - (a.end - a.start) ||
    b.score - a.score ||
    a.start - b.start
  )
}

function firstStartingAtOrAfter(sorted: Span[], start: number): number {
  let low = 0
  let high = sorted.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (sorted[middle].start < start) low = middle + 1
    else high = middle
  }
  return low
}
