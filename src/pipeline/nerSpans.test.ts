import { describe, expect, it } from 'vitest'
import emailInText from './fixtures/email-in-text.json'
import hyphenApostrophe from './fixtures/hyphen-apostrophe.json'
import nonAscii from './fixtures/non-ascii.json'
import okafor from './fixtures/okafor.json'
import repeatedName from './fixtures/repeated-name.json'
import unknownAndInvisible from './fixtures/unknown-and-invisible.json'
import whitespace from './fixtures/whitespace.json'
import { tokensToSpans } from './nerSpans.ts'
import type { RawToken } from './rawToken.ts'

const summary = (text: string, tokens: RawToken[]) =>
  tokensToSpans(text, tokens).spans.map((s) => [text.slice(s.start, s.end), s.type] as const)

// Tokens for a text made of single-piece words, e.g. words('Ann Lee', ['B-PER', 'I-PER']).
const words = (labels: string[]): RawToken[] =>
  labels.map((entity, i) => ({ entity, score: 0.9, index: i + 1, word: `w${i}` }))

describe('tokensToSpans on real model output', () => {
  it('repairs "Okafor" even though its last piece is labelled O', () => {
    expect(summary(okafor.text, okafor.tokens)).toEqual([
      ['Maria Okafor', 'PERSON'],
      ['Daniel Reyes', 'PERSON'],
      ['Acme Corp', 'ORG'],
      ['Lisbon', 'LOCATION'],
    ])
  })

  it('scores an entity as the mean of its pieces that carry an entity label', () => {
    const [maria] = tokensToSpans(okafor.text, okafor.tokens).spans
    // Maria, Ok, ##af are labelled; ##or is O and is left out of the mean.
    const labelled = okafor.tokens.slice(0, 3).map((t) => t.score)
    expect(maria.score).toBeCloseTo(labelled.reduce((a, b) => a + b) / 3, 10)
    expect(maria.source).toBe('ner')
  })

  it('keeps each occurrence of a repeated name separate and in the right place', () => {
    const { spans } = tokensToSpans(repeatedName.text, repeatedName.tokens)
    expect(spans.map((s) => repeatedName.text.slice(s.start, s.end))).toEqual(['Anna Lopez', 'Anna Lopez', 'Anna', 'Lopez'])
    expect(spans.map((s) => s.start)).toEqual([0, 15, 43, 57])
  })

  it('joins hyphenated and apostrophe names into one entity, and splits two people', () => {
    expect(summary(hyphenApostrophe.text, hyphenApostrophe.tokens)).toEqual([
      ['Mary-Jane O’Brien-Smith', 'PERSON'],
      ["Sean O'Connor", 'PERSON'],
      ['Dublin', 'LOCATION'],
    ])
  })

  it('handles non-ASCII names and repairs "Zoë" whose last piece is O', () => {
    expect(summary(nonAscii.text, nonAscii.tokens)).toEqual([
      ['José Müller-Łukasiewicz', 'PERSON'],
      ['São Paulo', 'LOCATION'],
      ['Zoë', 'PERSON'],
    ])
  })

  it('finds no entity in an email address the model labels O everywhere', () => {
    expect(summary(emailInText.text, emailInText.tokens)).toEqual([
      ['Daniel Reyes', 'PERSON'],
      ['Lisbon', 'LOCATION'],
    ])
  })

  it('spans the deleted invisible characters inside a name and reports the unreadable word', () => {
    const result = tokensToSpans(unknownAndInvisible.text, unknownAndInvisible.tokens)
    expect(result.spans.map((s) => unknownAndInvisible.text.slice(s.start, s.end))).toEqual([
      'Jo\u200bhn Smith',
      'Ana\u00adlise Rey',
    ])
    expect(result.unreadableWords).toBe(1)
  })

  it('crosses a tab and a line break only where the text has whitespace', () => {
    expect(summary(whitespace.text, whitespace.tokens)).toEqual([
      ['Sam\tCarter', 'PERSON'],
      ['Berlin', 'LOCATION'],
    ])
  })

  it('holds text.slice(start, end) === detected string and no overlap, for every fixture', () => {
    for (const { text, tokens } of [okafor, repeatedName, hyphenApostrophe, nonAscii, emailInText, unknownAndInvisible, whitespace]) {
      let previousEnd = 0
      for (const span of tokensToSpans(text, tokens).spans) {
        expect(span.start).toBeGreaterThanOrEqual(previousEnd)
        expect(span.end).toBeGreaterThan(span.start)
        expect(text.slice(span.start, span.end)).toMatch(/\S/)
        previousEnd = span.end
      }
    }
  })
})

describe('tokensToSpans B-/I- rules', () => {
  const run = (text: string, labels: string[]) =>
    tokensToSpans(text, words(labels).map((t, i) => ({ ...t, word: text.split(' ')[i] }))).spans.map((s) => text.slice(s.start, s.end))

  it('starts a new entity at every B- tag, even for the same type', () => {
    expect(run('Anna Lopez', ['B-PER', 'B-PER'])).toEqual(['Anna', 'Lopez'])
  })

  it('continues an entity with I- of the same type across whitespace', () => {
    expect(run('Anna Lopez', ['B-PER', 'I-PER'])).toEqual(['Anna Lopez'])
  })

  it('starts a new entity for an I- that follows a different type', () => {
    expect(run('Acme Lisbon', ['B-ORG', 'I-LOC'])).toEqual(['Acme', 'Lisbon'])
  })

  it('starts a new entity for an I- that follows an O word (no joining across a word)', () => {
    expect(run('Maria said Okafor', ['B-PER', 'O', 'I-PER'])).toEqual(['Maria', 'Okafor'])
  })

  it('starts an entity at an I- with nothing before it', () => {
    expect(run('Okafor', ['I-PER'])).toEqual(['Okafor'])
  })

  it('does not join across punctuation that is not a name connector', () => {
    expect(run('Anna , Lopez', ['B-PER', 'O', 'I-PER'])).toEqual(['Anna', 'Lopez'])
  })

  it('maps the four labels to span types and ignores unknown ones', () => {
    const types = tokensToSpans('a b c d e', words(['B-PER', 'B-ORG', 'B-LOC', 'B-MISC', 'B-XYZ']).map((t, i) => ({ ...t, word: 'abcde'[i] }))).spans.map((s) => s.type)
    expect(types).toEqual(['PERSON', 'ORG', 'LOCATION', 'MISC'])
  })

  it('returns no spans when every token is O', () => {
    expect(tokensToSpans('hello there', words(['O', 'O']).map((t, i) => ({ ...t, word: ['hello', 'there'][i] }))).spans).toEqual([])
  })
})
