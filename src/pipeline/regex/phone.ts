import { mergeSpans } from '../mergeSpans.ts'
import type { Span } from '../span.ts'
import { regexSpan, type Detector } from './detector.ts'

// A phone number is easy to confuse with dates, versions, ids and plain digit
// runs, so every pattern needs STRUCTURE: a leading +, or digit groups with
// separators in a known shape. A bare run of digits never matches.
//
// Not directly after a letter, digit, underscore, dot, plus, slash or hyphen
// ("ORD-415-555-0132" is an id, not a phone), and not directly before a
// letter, digit, underscore or a "-5" / ".5" continuation.
const BEFORE = String.raw`(?<![\p{L}\p{N}_.+/-])`
const AFTER = String.raw`(?![\p{L}\p{N}_]|[-.]\d)`
const pattern = (body: string) => new RegExp(`${BEFORE}${body}${AFTER}`, 'gu')

// +country code, then groups, each optionally in brackets: +1 (415) 555-0132,
// +49 (0)30 123456, +14155550132, +33 6 12 34 56 78. Checked for 8 to 15 digits below.
// Only the first two groups may be unseparated; later ones need a separator,
// which keeps backtracking small on long digit runs.
const INTERNATIONAL = pattern(
  String.raw`\+\d{1,3}(?:[ .-]?\(?\d{1,6}\)?){1,2}(?:[ .-]\(?\d{1,6}\)?){0,12}`,
)

// North America: (415) 555-0132, 415-555-0132, 415.555.0132, 1-800-555-0199
const NORTH_AMERICA = pattern(String.raw`(?:1[-. ])?(?:\(\d{3}\)[ .-]?|\d{3}[-. ])\d{3}[-. ]\d{4}`)

// Numbers with a leading 0 (UK, Germany, Korea, France...): 020 7946 0958,
// 07911 123456, 030 123456, 010-1234-5678, 01 23 45 67 89, 06.12.34.56.78
// A national match must not sit inside a longer run of digit groups, such as a
// card number: "0000 0000 0000 0000" is not a phone, so no part of it may be.
const national = (body: string) =>
  new RegExp(`(?<!\\d[ .-])${BEFORE}${body}${AFTER}(?![ .-]\\d)`, 'gu')
const NATIONAL_THREE_GROUPS = national(String.raw`0\d{2,4}[ -]\d{3,4}[ -]\d{3,4}`)
const NATIONAL_TWO_GROUPS = national(String.raw`0\d{2,4}[ -]\d{5,8}`)
const NATIONAL_PAIRS = national(String.raw`0\d(?:[ .]\d{2}){4}`)

const MIN_INTERNATIONAL_DIGITS = 8
const MAX_INTERNATIONAL_DIGITS = 15 // E.164, the international numbering plan

function internationalSpans(text: string): Span[] {
  return [...text.matchAll(INTERNATIONAL)]
    .filter((m) => {
      const digits = m[0].replace(/\D/g, '').length
      return digits >= MIN_INTERNATIONAL_DIGITS && digits <= MAX_INTERNATIONAL_DIGITS
    })
    .map((m) => regexSpan(m.index, m.index + m[0].length, 'PHONE'))
}

function spansOf(text: string, regex: RegExp): Span[] {
  return [...text.matchAll(regex)].map((m) => regexSpan(m.index, m.index + m[0].length, 'PHONE'))
}

export const phoneDetector: Detector = {
  name: 'phone',
  // The patterns can find the same number twice ("+1 415-555-0132" also holds
  // "415-555-0132"); merging keeps the longer one.
  detect: (text) =>
    mergeSpans([
      ...internationalSpans(text),
      ...[NORTH_AMERICA, NATIONAL_THREE_GROUPS, NATIONAL_TWO_GROUPS, NATIONAL_PAIRS].flatMap((regex) =>
        spansOf(text, regex),
      ),
    ]),
}
