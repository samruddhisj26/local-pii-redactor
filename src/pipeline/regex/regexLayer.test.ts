import { describe, expect, it } from 'vitest'
import { detectWithRegex, regexDetectors } from './index.ts'

const found = (text: string) => detectWithRegex(text).map((s) => [text.slice(s.start, s.end), s.type] as const)

describe('detectWithRegex', () => {
  it('finds every kind in one text, sorted by position', () => {
    const text =
      'Mail maria@acme.com or +351 912 345 678, host 192.168.10.24, card 4111 1111 1111 1111, key sk-proj-AbCdEfGh1234567890AbCdEfGh12.'
    expect(found(text)).toEqual([
      ['maria@acme.com', 'EMAIL'],
      ['+351 912 345 678', 'PHONE'],
      ['192.168.10.24', 'IP_ADDRESS'],
      ['4111 1111 1111 1111', 'CREDIT_CARD'],
      ['sk-proj-AbCdEfGh1234567890AbCdEfGh12', 'API_KEY'],
    ])
  })

  it('finds nothing in text full of dates, versions, order ids and ordinary numbers', () => {
    const text =
      'On 2024-01-15 (12/31/2024) we shipped v10.0.1 as order ORD-4821, invoice #20240115-0042, 3.14159 units, 1234567 items, Page 12-14, at 10:30:15.'
    expect(found(text)).toEqual([])
  })

  it('returns spans whose slice is exactly the detected string and that never overlap', () => {
    const text = 'a@b.co 415-555-0132 10.0.0.1 4111111111111111 AKIA' + 'IOSFODNN7EXAMPLE ::1 x@y.org'
    const spans = detectWithRegex(text)
    expect(spans).toHaveLength(7)
    for (let i = 0; i < spans.length; i++) {
      expect(spans[i].source).toBe('regex')
      expect(spans[i].score).toBe(1)
      if (i > 0) expect(spans[i].start).toBeGreaterThanOrEqual(spans[i - 1].end)
    }
  })

  it('gives the email its whole length when the address contains digits that look like other things', () => {
    expect(found('send to 415-555-0132@sms.example.com now')).toEqual([['415-555-0132@sms.example.com', 'EMAIL']])
  })

  it('names every detector', () => {
    expect(regexDetectors.map((d) => d.name)).toEqual(['email', 'phone', 'ip address', 'credit card', 'api key'])
  })
})

describe('regex safety on long adversarial input', () => {
  // A pattern with catastrophic backtracking takes minutes on these. Linear ones take
  // milliseconds; the limit is generous so a slow or busy machine does not fail the test.
  const LENGTH = 100_000
  const LIMIT_MS = 1500
  const inputs: Array<[string, string]> = [
    ['letters', 'a'.repeat(LENGTH)],
    ['digits', '1'.repeat(LENGTH)],
    ['digits and spaces', '1 '.repeat(LENGTH / 2)],
    ['digits and hyphens', '1-'.repeat(LENGTH / 2)],
    ['digit groups', '(1)'.repeat(LENGTH / 3)],
    ['plus signs', '+1'.repeat(LENGTH / 2)],
    ['plus and spaces', '+ 1 '.repeat(LENGTH / 4)],
    ['at signs', 'a@'.repeat(LENGTH / 2)],
    ['dotted domain', `a@${'a.'.repeat(LENGTH / 2)}`],
    ['email local part', `${'a.'.repeat(LENGTH / 2)}@`],
    ['dots', '1.'.repeat(LENGTH / 2)],
    ['colons', ':'.repeat(LENGTH)],
    ['hex groups', 'a:'.repeat(LENGTH / 2)],
    ['double colons', '1::'.repeat(LENGTH / 3)],
    ['sk prefixes', 'sk-'.repeat(LENGTH / 3)],
    ['jwt prefixes', 'eyJ'.repeat(LENGTH / 3)],
    ['jwt dots', `eyJ${'a'.repeat(20)}.eyJ${'a'.repeat(20)}.`.repeat(LENGTH / 50)],
    ['github prefixes', 'ghp_'.repeat(LENGTH / 4)],
    ['aws prefixes', 'AKIA'.repeat(LENGTH / 4)],
    ['zero prefixes', '0 '.repeat(LENGTH / 2)],
    ['long digit run then letter', `${'1'.repeat(LENGTH)}x`],
  ]

  it.each(inputs)('finishes quickly on %s', (_label, text) => {
    const started = performance.now()
    detectWithRegex(text)
    expect(performance.now() - started).toBeLessThan(LIMIT_MS)
  })
})
