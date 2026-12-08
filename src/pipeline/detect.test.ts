import { describe, expect, it } from 'vitest'
import { detectPii, type DetectDeps } from './detect.ts'
import emailInText from './fixtures/email-in-text.json'
import okafor from './fixtures/okafor.json'
import unknownAndInvisible from './fixtures/unknown-and-invisible.json'
import type { RawToken } from './rawToken.ts'

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length

/** Stands in for the model: answers with the saved real tokens of whichever fixture the chunk starts with. */
function fixtureDeps(): DetectDeps & { chunksSeen: string[] } {
  const chunksSeen: string[] = []
  return {
    chunksSeen,
    countTokens: countWords,
    classify: async (chunk) => {
      chunksSeen.push(chunk)
      if (chunk.startsWith(okafor.text)) return okafor.tokens
      if (chunk.startsWith(emailInText.text)) return emailInText.tokens
      if (chunk.startsWith(unknownAndInvisible.text)) return unknownAndInvisible.tokens
      return []
    },
  }
}

const summary = (text: string, spans: { start: number; end: number; type: string }[]) =>
  spans.map((s) => [text.slice(s.start, s.end), s.type])

describe('detectPii', () => {
  it('combines model spans and regex spans, sorted, with exact offsets', async () => {
    const result = await detectPii(emailInText.text, fixtureDeps(), { chunkTokenBudget: 100 })
    expect(summary(emailInText.text, result.spans)).toEqual([
      ['Daniel Reyes', 'PERSON'],
      ['daniel.reyes@acme-corp.com', 'EMAIL'],
      ['Lisbon', 'LOCATION'],
    ])
    expect(result.spans.map((s) => s.source)).toEqual(['ner', 'regex', 'ner'])
  })

  it('shifts each chunk’s spans by the chunk start so they point into the original text', async () => {
    const text = `${okafor.text}\n\n${emailInText.text}`
    const deps = fixtureDeps()
    // 10 words and 14 words: a budget of 15 puts each paragraph in its own chunk.
    const result = await detectPii(text, deps, { chunkTokenBudget: 15 })
    expect(result.chunkCount).toBe(2)
    expect(deps.chunksSeen).toHaveLength(2)
    expect(summary(text, result.spans)).toEqual([
      ['Maria Okafor', 'PERSON'],
      ['Daniel Reyes', 'PERSON'],
      ['Acme Corp', 'ORG'],
      ['Lisbon', 'LOCATION'],
      ['Daniel Reyes', 'PERSON'],
      ['daniel.reyes@acme-corp.com', 'EMAIL'],
      ['Lisbon', 'LOCATION'],
    ])
    // The second "Daniel Reyes" is the one in the second paragraph, not a copy of the first.
    expect(result.spans[4].start).toBe(text.lastIndexOf('Daniel Reyes'))
  })

  it('lets a regex email beat a model span that sits inside it', async () => {
    const text = 'Mail maria@acme.com'
    const pieces = ['Mail', 'maria', '@', 'acme', '.', 'com']
    const labels = ['O', 'B-PER', 'O', 'B-ORG', 'O', 'O']
    const tokens: RawToken[] = pieces.map((word, i) => ({ entity: labels[i], score: 0.9, index: i + 1, word }))
    const result = await detectPii(text, { countTokens: countWords, classify: async () => tokens })
    expect(summary(text, result.spans)).toEqual([['maria@acme.com', 'EMAIL']])
  })

  it('detects MISC but leaves it out of the result unless asked', async () => {
    const text = 'French fries'
    const tokens: RawToken[] = [
      { entity: 'B-MISC', score: 0.9, index: 1, word: 'French' },
      { entity: 'O', score: 0.9, index: 2, word: 'fries' },
    ]
    const deps: DetectDeps = { countTokens: countWords, classify: async () => tokens }
    expect((await detectPii(text, deps)).spans).toEqual([])
    const withMisc = await detectPii(text, deps, { reportMisc: true })
    expect(summary(text, withMisc.spans)).toEqual([['French', 'MISC']])
  })

  it('does not call the model for a chunk that is only whitespace', async () => {
    const deps = fixtureDeps()
    await detectPii('   \n\n  ', deps)
    expect(deps.chunksSeen).toEqual([])
    expect((await detectPii('', deps)).spans).toEqual([])
  })

  it('still analyses a single sentence longer than the budget', async () => {
    const text = Array.from({ length: 30 }, (_, i) => `word${i}`).join(' ')
    const deps = fixtureDeps()
    const result = await detectPii(text, deps, { chunkTokenBudget: 10 })
    expect(result.chunkCount).toBe(3)
    expect(deps.chunksSeen.join('')).toBe(text)
  })

  it('adds up the words the model could not read, over all chunks', async () => {
    const result = await detectPii(unknownAndInvisible.text, fixtureDeps())
    expect(result.unreadableWords).toBe(1)
    expect(summary(unknownAndInvisible.text, result.spans)).toEqual([
      ['Jo\u200bhn Smith', 'PERSON'],
      ['Ana\u00adlise Rey', 'PERSON'],
    ])
  })

  it('reports timings as non-negative numbers', async () => {
    const { timings } = await detectPii(okafor.text, fixtureDeps())
    for (const value of Object.values(timings)) expect(value).toBeGreaterThanOrEqual(0)
    expect(Object.keys(timings).sort()).toEqual(['chunkingMs', 'nerMs', 'regexMs', 'totalMs'])
  })
})
