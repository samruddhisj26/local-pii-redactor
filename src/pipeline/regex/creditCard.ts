import { mergeSpans } from '../mergeSpans.ts'
import type { Span } from '../span.ts'
import { regexSpan, type Detector } from './detector.ts'

// Card numbers are printed as one run, in groups of four, or (American
// Express) as 4-6-5. A separator must be the same each time (\1), so
// "4111 1111-1111 1111" does not match. Not part of a longer id ("ORD-4111...").
const BEFORE = String.raw`(?<![\p{L}\p{N}_.-])`
const AFTER = String.raw`(?![\p{L}\p{N}_]|[-.]\d)`
const pattern = (body: string) => new RegExp(`${BEFORE}${body}${AFTER}`, 'gu')

const ONE_RUN = pattern(String.raw`\d{13,19}`)
const GROUPS_OF_FOUR = pattern(String.raw`\d{4}([ -])\d{4}\1\d{4}\1\d{1,7}`)
const AMEX_GROUPS = pattern(String.raw`\d{4}([ -])\d{6}\1\d{4,5}`)

const MIN_DIGITS = 13
const MAX_DIGITS = 19

/** The Luhn check digit rule used by card numbers: random digit strings pass it about 1 time in 10. */
export function passesLuhn(digits: string): boolean {
  let sum = 0
  let double = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let value = Number(digits[i])
    if (double) {
      value *= 2
      if (value > 9) value -= 9
    }
    sum += value
    double = !double
  }
  return sum % 10 === 0
}

function isCardNumber(matched: string): boolean {
  const digits = matched.replace(/\D/g, '')
  if (digits.length < MIN_DIGITS || digits.length > MAX_DIGITS) return false
  // "0000 0000 0000 0000" passes Luhn but is a placeholder, not a card.
  if (new Set(digits).size === 1) return false
  return passesLuhn(digits)
}

export const creditCardDetector: Detector = {
  name: 'credit card',
  detect: (text) => {
    const spans: Span[] = []
    for (const regex of [ONE_RUN, GROUPS_OF_FOUR, AMEX_GROUPS]) {
      for (const match of text.matchAll(regex)) {
        if (isCardNumber(match[0])) spans.push(regexSpan(match.index, match.index + match[0].length, 'CREDIT_CARD'))
      }
    }
    return mergeSpans(spans)
  },
}
