import type { Span, SpanType } from '../pipeline/span.ts'

export interface TypeCount {
  type: SpanType
  count: number
}

/** How many spans of each type, most frequent first (ties keep the order of first appearance). */
export function countByType(spans: readonly Span[]): TypeCount[] {
  const counts = new Map<SpanType, number>()
  for (const { type } of spans) counts.set(type, (counts.get(type) ?? 0) + 1)
  // Array.prototype.sort is stable, so equal counts stay in insertion order.
  return [...counts].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count)
}
