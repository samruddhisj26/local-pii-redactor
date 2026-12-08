import { describe, expect, it } from 'vitest'
import { SAMPLE_TEXT } from '../model/sampleText.ts'
import type { Span, SpanType } from '../pipeline/span.ts'
import { findPlaceholderShapes } from './placeholder.ts'
import { redact } from './redact.ts'
import { restore } from './restore.ts'
import { restoreExact } from './restoreExact.ts'
import { emptySession } from './session.ts'
import { makeRandom } from './seededRandom.ts'
import { spansFor } from './spansFor.ts'

// restoreExact undoes one redaction exactly; restore(text, session) is the
// "any pasted text" version that only knows the first surface form per placeholder.
function exactRoundTrip(text: string, spans: readonly Span[]): string {
  const { redactedText, replacements } = redact(text, spans, emptySession())
  return restoreExact(redactedText, replacements)
}

describe('round trip', () => {
  it('is exact for the sample text, with both restore functions', () => {
    const spans = spansFor(SAMPLE_TEXT, [
      ['Maria Okafor', 'PERSON'],
      ['Daniel Reyes', 'PERSON'],
      ['Acme Corp', 'ORG'],
      ['Lisbon', 'LOCATION'],
      ['maria.okafor@acme-corp.example', 'EMAIL'],
      ['+351 912 345 678', 'PHONE'],
      ['192.168.10.24', 'IP_ADDRESS'],
      ['4111 1111 1111 1111', 'CREDIT_CARD'],
      ['sk-proj-AbCdEfGh1234567890AbCdEfGh12', 'API_KEY'],
    ])
    const redaction = redact(SAMPLE_TEXT, spans, emptySession())
    expect(restoreExact(redaction.redactedText, redaction.replacements)).toBe(SAMPLE_TEXT)
    expect(restore(redaction.redactedText, redaction.session).restoredText).toBe(SAMPLE_TEXT)
  })

  describe('one entity written in different casing and spacing', () => {
    const text = 'Maria Okafor wrote. MARIA OKAFOR signed. maria  okafor left.'
    const spans = spansFor(text, [['Maria Okafor', 'PERSON'], ['MARIA OKAFOR', 'PERSON'], ['maria  okafor', 'PERSON']])
    const redaction = redact(text, spans, emptySession())

    it('shares one placeholder', () => {
      expect(redaction.redactedText).toBe('[PERSON_1] wrote. [PERSON_1] signed. [PERSON_1] left.')
    })

    it('restoreExact returns the text exactly, because each redaction keeps its own originals', () => {
      expect(restoreExact(redaction.redactedText, redaction.replacements)).toBe(text)
    })

    it('restore with only the session returns the first surface form everywhere (exactness is lost, by design)', () => {
      expect(restore(redaction.redactedText, redaction.session).restoredText).toBe(
        'Maria Okafor wrote. Maria Okafor signed. Maria Okafor left.',
      )
    })
  })

  it('is exact for adjacent spans', () => {
    const text = 'AnnBoCy'
    expect(exactRoundTrip(text, spansFor(text, [['Ann', 'PERSON'], ['Bo', 'PERSON'], ['Cy', 'ORG']]))).toBe(text)
    expect(redact(text, spansFor(text, [['Ann', 'PERSON'], ['Bo', 'PERSON'], ['Cy', 'ORG']]), emptySession()).redactedText).toBe(
      '[PERSON_1][PERSON_2][ORG_1]',
    )
  })

  it('is exact for spans at the very start and the very end, and for a text that is one span', () => {
    const text = 'Ann met Bo'
    expect(exactRoundTrip(text, spansFor(text, [['Ann', 'PERSON'], ['Bo', 'PERSON']]))).toBe(text)
    expect(exactRoundTrip('Ann', spansFor('Ann', [['Ann', 'PERSON']]))).toBe('Ann')
  })

  it('is exact for emoji and other characters outside the basic plane', () => {
    const text = '😀 Zoë 𝔘𝔫𝔦 met 👩🏽‍💻 Ann 😀'
    const spans = spansFor(text, [['Zoë', 'PERSON'], ['𝔘𝔫𝔦', 'ORG'], ['👩🏽‍💻', 'MISC'], ['Ann', 'PERSON']])
    const redaction = redact(text, spans, emptySession())
    expect(redaction.redactedText).toBe('😀 [PERSON_1] [ORG_1] met [MISC_1] [PERSON_2] 😀')
    expect(restoreExact(redaction.redactedText, redaction.replacements)).toBe(text)
    expect(restore(redaction.redactedText, redaction.session).restoredText).toBe(text)
  })

  it('leaves pre-existing placeholder-shaped text alone in both directions', () => {
    const text = 'Notes on [PERSON_1] and [PERSON_2]: Ann signed.'
    const redaction = redact(text, spansFor(text, [['Ann', 'PERSON']]), emptySession())
    expect(redaction.redactedText).toBe('Notes on [PERSON_1] and [PERSON_2]: [PERSON_3] signed.')
    expect(restoreExact(redaction.redactedText, redaction.replacements)).toBe(text)
    // Even the session-only restore cannot turn the literal text into data.
    expect(restore(redaction.redactedText, redaction.session).restoredText).toBe(text)
  })

  describe('random texts and span sets (seeded)', () => {
    const PIECES = [
      'Ann', 'ann', 'ANN', 'Bo', 'Acme Corp', 'acme  corp', '😀', '𝔘', 'é', ' ', ' ', '  ', '\n', '.', ',',
      '[PERSON_1]', '[PERSON_2]', '[ORG_1]', '[PERSON_01]', '[IP_ADDRESS_3]', '[', ']', '$&', 'x', '9',
    ]
    const TYPES: SpanType[] = ['PERSON', 'ORG', 'LOCATION', 'MISC', 'EMAIL', 'PHONE', 'IP_ADDRESS', 'API_KEY', 'CREDIT_CARD']

    function randomCase(seed: number) {
      const random = makeRandom(seed)
      let text = ''
      const spans: Span[] = []
      for (let i = random.int(30); i >= 0; i--) {
        const piece = random.pick(PIECES)
        if (random.next() < 0.5) {
          spans.push({ start: text.length, end: text.length + piece.length, type: random.pick(TYPES), source: 'ner', score: 1 })
        }
        text += piece
      }
      return { text, spans }
    }

    it('round-trips 400 generated cases, and a second redaction in the same session still restores exactly', () => {
      for (let seed = 1; seed <= 400; seed++) {
        const { text, spans } = randomCase(seed)
        const first = redact(text, spans, emptySession())
        expect(restoreExact(first.redactedText, first.replacements), `seed ${seed}`).toBe(text)

        // The second text ends with literals equal to placeholders the first redaction issued.
        const other = randomCase(seed + 1000)
        const issued = Object.keys(first.session.originalByPlaceholder)
        const otherText = `${other.text} ${issued.join(' ')}`
        const second = redact(otherText, other.spans, first.session)
        expect(restoreExact(second.redactedText, second.replacements), `seed ${seed} second`).toBe(otherText)

        const literals = new Set(findPlaceholderShapes(otherText))
        for (const { start, end } of second.replacements) {
          expect(literals.has(second.redactedText.slice(start, end)), `seed ${seed} collision`).toBe(false)
        }
      }
    })
  })
})
