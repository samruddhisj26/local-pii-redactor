import { describe, expect, it } from 'vitest'
import { splitIntoChunks } from './chunking.ts'

// A stand-in for the tokenizer: one token per whitespace-separated word.
const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length
// One token per 4 characters, so a long string with no spaces still costs tokens.
const countQuarters = (text: string) => Math.ceil(text.length / 4)
const countChars = (text: string) => text.length

const words = (n: number, prefix = 'w') => Array.from({ length: n }, (_, i) => `${prefix}${i}`).join(' ')

/** Every chunk fits, and together the chunks are the whole text with nothing lost or repeated. */
function expectCleanPartition(text: string, counter: (t: string) => number, budget: number) {
  const chunks = splitIntoChunks(text, counter, budget)
  let position = 0
  for (const chunk of chunks) {
    expect(chunk.start).toBe(position)
    expect(chunk.end).toBeGreaterThan(chunk.start)
    expect(counter(text.slice(chunk.start, chunk.end))).toBeLessThanOrEqual(budget)
    position = chunk.end
  }
  expect(position).toBe(text.length)
  return chunks
}

describe('splitIntoChunks', () => {
  it('returns one chunk for text that fits', () => {
    expect(splitIntoChunks('short text', countWords, 10)).toEqual([{ start: 0, end: 10 }])
  })

  it('returns no chunks for empty text', () => {
    expect(splitIntoChunks('', countWords, 10)).toEqual([])
  })

  it('splits at a paragraph break when one is available', () => {
    const text = `${words(6, 'a')}\n\n${words(6, 'b')}`
    const chunks = expectCleanPartition(text, countWords, 8)
    expect(chunks).toHaveLength(2)
    expect(text.slice(chunks[0].start, chunks[0].end)).toBe(`${words(6, 'a')}\n\n`)
  })

  it('packs several short paragraphs into one chunk', () => {
    const text = 'one two\n\nthree four\n\nfive six\n\nseven eight'
    const chunks = expectCleanPartition(text, countWords, 4)
    expect(chunks).toHaveLength(2)
    expect(text.slice(chunks[0].start, chunks[0].end)).toBe('one two\n\nthree four\n\n')
  })

  it('falls back to sentence ends when a paragraph is too long', () => {
    const text = 'One two three. Four five six. Seven eight nine.'
    const chunks = expectCleanPartition(text, countWords, 6)
    expect(chunks.map((c) => text.slice(c.start, c.end))).toEqual(['One two three. Four five six. ', 'Seven eight nine.'])
  })

  it('splits a single sentence longer than the budget at spaces instead of dropping it', () => {
    const text = `${words(25)}.`
    const chunks = expectCleanPartition(text, countWords, 5)
    expect(chunks).toHaveLength(5)
  })

  it('splits a single unbroken string by characters as a last resort', () => {
    const text = 'x'.repeat(100) // 25 tokens, no whitespace anywhere
    const chunks = expectCleanPartition(text, countQuarters, 10)
    expect(chunks.length).toBeGreaterThanOrEqual(3)
  })

  it('never cuts a surrogate pair in half', () => {
    const text = '😀'.repeat(20) // 20 emoji, 40 code units, 1 token per code unit
    const chunks = expectCleanPartition(text, countChars, 5)
    for (const chunk of chunks) {
      const piece = text.slice(chunk.start, chunk.end)
      expect(piece).not.toMatch(/^[\udc00-\udfff]|[\ud800-\udbff]$/)
    }
  })

  it('handles a long mixed text without losing or repeating a character', () => {
    const paragraph = `${words(30, 'p')}. ${words(30, 'q')}. ${words(30, 'r')}.`
    const text = Array.from({ length: 12 }, () => paragraph).join('\n\n')
    const chunks = expectCleanPartition(text, countWords, 40)
    expect(chunks.length).toBeGreaterThan(5)
  })

  it('keeps whitespace-only text as a chunk so offsets still cover the input', () => {
    expect(splitIntoChunks('   \n ', countWords, 3)).toEqual([{ start: 0, end: 5 }])
  })
})
