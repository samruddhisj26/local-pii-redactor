import { describe, expect, it } from 'vitest'
import { SAMPLE_TEXT } from '../model/sampleText.ts'
import { restoreExact } from './restoreExact.ts'
import { redact } from './redact.ts'
import { emptySession } from './session.ts'
import { spansFor } from './spansFor.ts'

describe('redact', () => {
  it('replaces spans by offset and numbers each type in order of first appearance', () => {
    const text = 'Ann met Bo at Acme. Then Bo met Cy.'
    const spans = spansFor(text, [['Ann', 'PERSON'], ['Bo', 'PERSON'], ['Acme', 'ORG'], ['Bo', 'PERSON'], ['Cy', 'PERSON']])
    const { redactedText } = redact(text, spans, emptySession())
    expect(redactedText).toBe('[PERSON_1] met [PERSON_2] at [ORG_1]. Then [PERSON_2] met [PERSON_3].')
  })

  it('does not touch unmarked text that happens to match a detected string', () => {
    // "Bo" inside "Bob" is not a span, so a search-and-replace would damage it.
    const text = 'Bob and Bo'
    const lastBo = { start: 8, end: 10, type: 'PERSON' as const, source: 'ner' as const, score: 1 }
    expect(redact(text, [lastBo], emptySession()).redactedText).toBe('Bob and [PERSON_1]')
  })

  it('gives the same entity the same placeholder in a later redaction of the same session', () => {
    const first = redact('Ann and Bo', spansFor('Ann and Bo', [['Ann', 'PERSON'], ['Bo', 'PERSON']]), emptySession())
    const secondText = 'Cy, then bo, then ANN'
    const second = redact(secondText, spansFor(secondText, [['Cy', 'PERSON'], ['bo', 'PERSON'], ['ANN', 'PERSON']]), first.session)
    expect(second.redactedText).toBe('[PERSON_3], then [PERSON_2], then [PERSON_1]')
  })

  it('treats case and whitespace differences as the same entity and stores the first form seen', () => {
    const text = 'Maria  Okafor, MARIA OKAFOR'
    const { session, redactedText } = redact(
      text,
      spansFor(text, [['Maria  Okafor', 'PERSON'], ['MARIA OKAFOR', 'PERSON']]),
      emptySession(),
    )
    expect(redactedText).toBe('[PERSON_1], [PERSON_1]')
    expect(session.originalByPlaceholder['[PERSON_1]']).toBe('Maria  Okafor')
  })

  it('returns the text unchanged for an empty span list', () => {
    const result = redact('nothing here', [], emptySession())
    expect(result.redactedText).toBe('nothing here')
    expect(result.replacements).toEqual([])
  })

  it('leaves the session it was given unchanged', () => {
    const before = redact('Ann', spansFor('Ann', [['Ann', 'PERSON']]), emptySession()).session
    const snapshot = structuredClone(before)
    const text = 'Zed, Ann and [PERSON_7]'
    redact(text, spansFor(text, [['Zed', 'PERSON'], ['Ann', 'PERSON']]), before)
    expect(before).toEqual(snapshot)
  })

  it('uses a placeholder type name for every span type', () => {
    const text = 'a b c d e f g h i'
    const types = ['PERSON', 'ORG', 'LOCATION', 'MISC', 'EMAIL', 'PHONE', 'IP_ADDRESS', 'API_KEY', 'CREDIT_CARD'] as const
    const spans = spansFor(text, types.map((type, i) => ['abcdefghi'[i], type] as const))
    expect(redact(text, spans, emptySession()).redactedText).toBe(
      '[PERSON_1] [ORG_1] [LOCATION_1] [MISC_1] [EMAIL_1] [PHONE_1] [IP_ADDRESS_1] [API_KEY_1] [CREDIT_CARD_1]',
    )
  })

  it('redacts the sample text with the expected placeholders', () => {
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
    const { redactedText } = redact(SAMPLE_TEXT, spans, emptySession())
    expect(redactedText).toContain('[PERSON_1] emailed [PERSON_2] from [ORG_1] in [LOCATION_1].')
    expect(redactedText).not.toContain('Maria')
  })

  describe('collision rule: numbers already written in the input are never handed out', () => {
    it('skips a placeholder-shaped number that is already in the text', () => {
      const text = 'The doc says [PERSON_1] is a placeholder. Ann wrote it.'
      const { redactedText } = redact(text, spansFor(text, [['Ann', 'PERSON']]), emptySession())
      expect(redactedText).toBe('The doc says [PERSON_1] is a placeholder. [PERSON_2] wrote it.')
    })

    it('only reserves numbers of the type that appears', () => {
      const text = '[ORG_1] and Ann'
      expect(redact(text, spansFor(text, [['Ann', 'PERSON']]), emptySession()).redactedText).toBe('[ORG_1] and [PERSON_1]')
    })

    it('keeps the reservation for later redactions in the same session', () => {
      const first = redact('see [PERSON_2]', [], emptySession())
      const text = 'Ann, Bo'
      const second = redact(text, spansFor(text, [['Ann', 'PERSON'], ['Bo', 'PERSON']]), first.session)
      expect(second.redactedText).toBe('[PERSON_1], [PERSON_3]')
    })

    it('never hands out a placeholder equal to a literal that matches one issued by an earlier redaction', () => {
      const first = redact('Maria hi', spansFor('Maria hi', [['Maria', 'PERSON']]), emptySession())
      const text = 'Literal [PERSON_1] vs Maria again'
      const second = redact(text, spansFor(text, [['Maria', 'PERSON']]), first.session)
      expect(second.redactedText).toBe('Literal [PERSON_1] vs [PERSON_2] again')
      expect(restoreExact(second.redactedText, second.replacements)).toBe(text)
      // Text redacted earlier stays restorable, and later redactions keep the new number.
      expect(second.session.originalByPlaceholder).toEqual({ '[PERSON_1]': 'Maria', '[PERSON_2]': 'Maria' })
      const third = redact('Maria', spansFor('Maria', [['Maria', 'PERSON']]), second.session)
      expect(third.redactedText).toBe('[PERSON_2]')
    })

    it('ignores shapes that are not placeholders of ours', () => {
      const text = '[PERSON_x] [person_1] [PERSON_] Ann'
      expect(redact(text, spansFor(text, [['Ann', 'PERSON']]), emptySession()).redactedText).toBe(
        '[PERSON_x] [person_1] [PERSON_] [PERSON_1]',
      )
    })
  })

  describe('performance', () => {
    it('redacts thousands of distinct entities in one linear pass', () => {
      const count = 5000
      const words = Array.from({ length: count }, (_, i) => `Name${i}`)
      const text = words.join(' ')
      let start = 0
      const spans = words.map((word) => {
        const span = { start, end: start + word.length, type: 'PERSON' as const, source: 'ner' as const, score: 1 }
        start += word.length + 1
        return span
      })
      const began = performance.now()
      const result = redact(text, spans, emptySession())
      expect(performance.now() - began).toBeLessThan(2000)
      expect(result.redactedText.endsWith('[PERSON_5000]')).toBe(true)
    })
  })

  describe('invalid spans', () => {
    const span = (start: number, end: number) => ({ start, end, type: 'PERSON' as const, source: 'ner' as const, score: 1 })
    it('rejects overlapping, unsorted, empty and out-of-range spans', () => {
      expect(() => redact('abcdef', [span(0, 3), span(2, 4)], emptySession())).toThrow(RangeError)
      expect(() => redact('abcdef', [span(3, 4), span(0, 1)], emptySession())).toThrow(RangeError)
      expect(() => redact('abcdef', [span(2, 2)], emptySession())).toThrow(RangeError)
      expect(() => redact('abcdef', [span(4, 9)], emptySession())).toThrow(RangeError)
      expect(() => redact('abcdef', [span(-1, 2)], emptySession())).toThrow(RangeError)
    })

    it('rejects non-integer offsets', () => {
      expect(() => redact('abcdef', [span(0.5, 3)], emptySession())).toThrow(RangeError)
      expect(() => redact('abcdef', [span(1, 2.5)], emptySession())).toThrow(RangeError)
      expect(() => redact('abcdef', [span(0, Number.NaN)], emptySession())).toThrow(RangeError)
    })

    it('rejects a boundary between the two halves of a surrogate pair', () => {
      const text = 'a😀b' // the emoji is two code units, at 1 and 2
      expect(() => redact(text, [span(2, 3)], emptySession())).toThrow(RangeError)
      expect(() => redact(text, [span(0, 2)], emptySession())).toThrow(RangeError)
      expect(redact(text, [span(1, 3)], emptySession()).redactedText).toBe('a[PERSON_1]b')
    })
  })
})
