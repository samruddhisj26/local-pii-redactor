import { describe, expect, it } from 'vitest'
import { phoneDetector } from './phone.ts'

const found = (text: string) => phoneDetector.detect(text).map((s) => text.slice(s.start, s.end))

describe('phoneDetector matches', () => {
  it.each([
    '+1 415-555-0132',
    '+1 (415) 555-0132',
    '+44 20 7946 0958',
    '+351 912 345 678',
    '+91 98765 43210',
    '+49 (0)30 123456',
    '+14155550132',
    '(415) 555-0132',
    '415-555-0132',
    '415.555.0132',
    '415 555 0132',
    '1-800-555-0199',
    '020 7946 0958',
    '07911 123456',
    '030 123456',
    '010-1234-5678',
    '01 23 45 67 89',
    '06.12.34.56.78',
  ])('the number %s', (number) => {
    expect(found(`call ${number} today`)).toEqual([number])
  })

  it('leaves out a full stop that ends the sentence', () => {
    expect(found('Ring +44 20 7946 0958.')).toEqual(['+44 20 7946 0958'])
  })

  it.each([
    ['Call +33 6 12 34 56 78 now', '+33 6 12 34 56 78'],
    ['+33 1 23 45 67 89.', '+33 1 23 45 67 89'],
    ['(call +33 6 12 34 56 78, please)', '+33 6 12 34 56 78'],
  ])('keeps a number written in pairs whole: %s', (text, number) => {
    expect(found(text)).toEqual([number])
  })

  it('returns one span for an international number, not also its national part', () => {
    expect(found('+1 415-555-0132')).toHaveLength(1)
  })

  it('finds two numbers and reports type PHONE from source regex', () => {
    const text = 'a 415-555-0132 or 020 7946 0958'
    const spans = phoneDetector.detect(text)
    expect(spans.map((s) => text.slice(s.start, s.end))).toEqual(['415-555-0132', '020 7946 0958'])
    expect(spans[0]).toMatchObject({ type: 'PHONE', source: 'regex', score: 1 })
  })
})

describe('phoneDetector does not match', () => {
  it.each([
    ['an ISO date', '2024-01-15'],
    ['an ISO date with a time', '2024-01-15T10:30:00'],
    ['a US date', '12/31/2024'],
    ['a short date', '01-02-2024'],
    ['a version number', 'version 1.2.3'],
    ['a four-part version with a v', 'v10.0.0.1'],
    ['an IPv4 address', '192.168.1.1'],
    ['a time', '10:30:15'],
    ['an order id with a prefix', 'ORD-415-555-0132'],
    ['an invoice number', 'Invoice #20240115-0042'],
    ['an order number', 'order 4821'],
    ['a seven digit number', '1234567'],
    ['a bare ten digit number', '1234567890'],
    ['a decimal', '3.14159'],
    ['a social security shaped number', '123-45-6789'],
    ['a page range', 'Page 12-14'],
    ['an ISBN', 'ISBN 978-3-16-148410-0'],
    ['coordinates', 'coords 40.7128, -74.0060'],
    ['a card number', '4111 1111 1111 1111'],
    ['a plus sign in arithmetic', '3 + 4 = 7'],
    ['a score', 'Score +12 to +3 today'],
    ['a short plus number', '+1234567'],
    ['a percentage', '+12.5% growth'],
    ['a card-like run that fails Luhn', '0000 0000 0000 0000'],
    ['an id-like run of four groups', '0123 4567 8901 2345'],
  ])('%s', (_label, text) => {
    expect(found(text)).toEqual([])
  })
})
