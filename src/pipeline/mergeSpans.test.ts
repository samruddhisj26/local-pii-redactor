import { describe, expect, it } from 'vitest'
import { mergeSpans } from './mergeSpans.ts'
import type { Span, SpanSource, SpanType } from './span.ts'

const span = (start: number, end: number, type: SpanType, source: SpanSource, score = 0.9): Span => ({
  start, end, type, source, score,
})
const ner = (start: number, end: number, score = 0.9, type: SpanType = 'PERSON') => span(start, end, type, 'ner', score)
const regex = (start: number, end: number, type: SpanType = 'EMAIL') => span(start, end, type, 'regex', 1)
const ranges = (spans: Span[]) => spans.map((s) => [s.start, s.end])

function expectSortedAndDisjoint(spans: Span[]) {
  for (let i = 1; i < spans.length; i++) expect(spans[i].start).toBeGreaterThanOrEqual(spans[i - 1].end)
}

describe('mergeSpans', () => {
  it('returns an empty list for no spans', () => {
    expect(mergeSpans([])).toEqual([])
  })

  it('sorts spans by start', () => {
    expect(ranges(mergeSpans([ner(20, 25), ner(0, 5), ner(10, 15)]))).toEqual([[0, 5], [10, 15], [20, 25]])
  })

  it('keeps touching spans: sharing a boundary is not an overlap', () => {
    expect(ranges(mergeSpans([ner(5, 10), ner(0, 5)]))).toEqual([[0, 5], [5, 10]])
  })

  it('lets a regex span beat NER spans that sit inside it', () => {
    // "maria@acme.com" with "maria" and "acme" found as a person and a company.
    const merged = mergeSpans([ner(0, 5), ner(6, 10, 0.99, 'ORG'), regex(0, 14)])
    expect(merged).toEqual([regex(0, 14)])
  })

  it('lets a regex span beat an NER span that is longer or only partly overlapping', () => {
    expect(mergeSpans([ner(0, 30, 0.99), regex(10, 20)])).toEqual([regex(10, 20)])
    expect(mergeSpans([ner(0, 12, 0.99), regex(10, 20)])).toEqual([regex(10, 20)])
  })

  it('keeps an NER span that does not overlap the regex span', () => {
    expect(ranges(mergeSpans([ner(0, 5), regex(6, 20)]))).toEqual([[0, 5], [6, 20]])
  })

  it('prefers the longer span between two of the same source', () => {
    expect(mergeSpans([ner(0, 5, 0.99), ner(3, 12, 0.5)])).toEqual([ner(3, 12, 0.5)])
    expect(mergeSpans([regex(0, 10, 'PHONE'), regex(2, 6, 'CREDIT_CARD')])).toEqual([regex(0, 10, 'PHONE')])
  })

  it('prefers the higher score when the lengths are equal', () => {
    expect(mergeSpans([ner(0, 5, 0.6), ner(3, 8, 0.9)])).toEqual([ner(3, 8, 0.9)])
  })

  it('prefers the earlier span when length and score are equal', () => {
    expect(mergeSpans([ner(3, 8, 0.9), ner(0, 5, 0.9)])).toEqual([ner(0, 5, 0.9)])
  })

  it('collapses exact duplicates into one', () => {
    expect(mergeSpans([ner(0, 5), ner(0, 5), ner(0, 5)])).toEqual([ner(0, 5)])
    expect(mergeSpans([regex(0, 5), regex(0, 5)])).toEqual([regex(0, 5)])
  })

  it('collapses identical ranges of different sources to the regex one', () => {
    expect(mergeSpans([ner(0, 5), regex(0, 5, 'PHONE')])).toEqual([regex(0, 5, 'PHONE')])
  })

  it('resolves a nested NER span in favour of the outer one', () => {
    expect(mergeSpans([ner(2, 4, 0.99), ner(0, 10, 0.5)])).toEqual([ner(0, 10, 0.5)])
  })

  it('resolves a chain where only neighbours overlap: the longest wins and both neighbours go', () => {
    // A [0,10) overlaps B [8,20), B overlaps C [18,28). B is the longest.
    expect(ranges(mergeSpans([ner(0, 10), ner(8, 20), ner(18, 28)]))).toEqual([[8, 20]])
  })

  it('keeps the ends of a chain when the middle loses, if the ends no longer overlap anything', () => {
    // The regex span removes the middle NER span; A and C overlap only B, so both survive.
    expect(ranges(mergeSpans([ner(0, 10), ner(8, 20), ner(18, 28), regex(5, 25)]))).toEqual([[5, 25]])
    expect(ranges(mergeSpans([ner(0, 6), ner(5, 20), ner(19, 28), regex(8, 17)]))).toEqual([[0, 6], [8, 17], [19, 28]])
  })

  it('never returns an overlap, whatever the input order', () => {
    const input = [
      ner(0, 8), ner(5, 15), regex(12, 25), ner(20, 30), ner(28, 40), ner(40, 41),
      regex(3, 4, 'IP_ADDRESS'), ner(0, 8), ner(33, 36, 0.99), regex(35, 50, 'API_KEY'),
    ]
    const reversed = [...input].reverse()
    expectSortedAndDisjoint(mergeSpans(input))
    expectSortedAndDisjoint(mergeSpans(reversed))
    // Same winners either way, because ties are broken by range and score, not input order.
    expect(ranges(mergeSpans(input))).toEqual(ranges(mergeSpans(reversed)))
  })

  it('does not change its input', () => {
    const input = [ner(8, 20), ner(0, 10)]
    const copy = structuredClone(input)
    mergeSpans(input)
    expect(input).toEqual(copy)
  })

  it('drops empty spans', () => {
    expect(mergeSpans([ner(4, 4), ner(6, 5)])).toEqual([])
  })
})
