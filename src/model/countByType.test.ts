import { describe, expect, it } from 'vitest'
import type { Span, SpanType } from '../pipeline/span.ts'
import { countByType } from './countByType.ts'

const span = (type: SpanType): Span => ({ start: 0, end: 1, type, source: 'ner', score: 1 })

describe('countByType', () => {
  it('counts nothing for no spans', () => {
    expect(countByType([])).toEqual([])
  })

  it('counts per type, most frequent first, ties in order of first appearance', () => {
    const spans = [span('EMAIL'), span('PERSON'), span('PERSON'), span('PHONE'), span('PERSON'), span('EMAIL')]
    expect(countByType(spans)).toEqual([
      { type: 'PERSON', count: 3 },
      { type: 'EMAIL', count: 2 },
      { type: 'PHONE', count: 1 },
    ])
  })
})
