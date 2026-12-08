import { describe, expect, it } from 'vitest'
import type { Span } from '../pipeline/span.ts'
import { buildSegments } from './highlightSegments.ts'

const span = (start: number, end: number): Span => ({ start, end, type: 'PERSON', source: 'ner', score: 0.9 })

describe('buildSegments', () => {
  it('returns one plain segment when there are no spans', () => {
    expect(buildSegments('hello', [])).toEqual([{ text: 'hello', span: null }])
  })

  it('returns nothing for empty text', () => {
    expect(buildSegments('', [])).toEqual([])
  })

  it('splits text into plain and highlighted parts that join back to the original', () => {
    const text = 'Hi Ann Lee, bye Bo.'
    const spans = [span(3, 10), span(16, 18)]
    const segments = buildSegments(text, spans)
    expect(segments.map((s) => s.text).join('')).toBe(text)
    expect(segments.map((s) => [s.text, s.span !== null])).toEqual([
      ['Hi ', false],
      ['Ann Lee', true],
      [', bye ', false],
      ['Bo', true],
      ['.', false],
    ])
  })

  it('makes no empty segment for spans at the edges or touching each other', () => {
    const segments = buildSegments('abcdef', [span(0, 3), span(3, 6)])
    expect(segments.map((s) => s.text)).toEqual(['abc', 'def'])
  })

  it('keeps each segment’s span so the page can label it', () => {
    const [, highlighted] = buildSegments('x Ann', [span(2, 5)])
    expect(highlighted.span).toEqual(span(2, 5))
  })
})
