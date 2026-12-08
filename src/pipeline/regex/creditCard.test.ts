import { describe, expect, it } from 'vitest'
import { creditCardDetector, passesLuhn } from './creditCard.ts'

const found = (text: string) => creditCardDetector.detect(text).map((s) => text.slice(s.start, s.end))

describe('passesLuhn', () => {
  it('accepts the published test numbers', () => {
    for (const number of ['4111111111111111', '5500000000000004', '378282246310005', '6011111111111117']) {
      expect(passesLuhn(number)).toBe(true)
    }
  })

  it('rejects a number with one digit changed', () => {
    expect(passesLuhn('4111111111111112')).toBe(false)
    expect(passesLuhn('1234567890123456')).toBe(false)
  })
})

describe('creditCardDetector matches', () => {
  it.each([
    '4111 1111 1111 1111',
    '4111-1111-1111-1111',
    '4111111111111111',
    '5500 0000 0000 0004',
    '3782 822463 10005', // American Express groups 4-6-5
    '6011 1111 1111 1117',
  ])('the Luhn-valid number %s', (number) => {
    expect(found(`Card: ${number}.`)).toEqual([number])
  })

  it('reports type CREDIT_CARD from source regex', () => {
    expect(creditCardDetector.detect('4111111111111111')).toEqual([
      { start: 0, end: 16, type: 'CREDIT_CARD', source: 'regex', score: 1 },
    ])
  })
})

describe('creditCardDetector does not match', () => {
  it.each([
    ['a 16-digit number that fails Luhn', '4111 1111 1111 1112'],
    ['another failing 16-digit number', '1234567890123456'],
    ['a failing number with spaces', '1234 5678 9012 3456'],
    ['a 13-digit timestamp that fails Luhn', 'ts 1700000000000'],
    ['sixteen zeros, which pass Luhn', '0000 0000 0000 0000'],
    ['an eight digit number', 'order 12345678'],
    ['a date', '2024-01-15'],
    ['an order id with a prefix', 'ORD-4111111111111111'],
    ['a tracking code with letters', '1Z999AA10123456784'],
    ['a decimal', '1.4111111111111111'],
    ['digits in several unrelated groups', '41 11 11 11 11 11 11 11'],
    ['more than nineteen digits', '41111111111111111111'],
    ['a phone number', '+1 415 555 0132'],
  ])('%s', (_label, text) => {
    expect(found(text)).toEqual([])
  })
})
