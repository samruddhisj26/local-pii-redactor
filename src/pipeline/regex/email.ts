import { regexSpan, type Detector } from './detector.ts'

// local part @ one or more dot-separated labels, then a top-level domain of
// letters only (so "5@3.50" is not an address). Lengths follow the email RFC
// limits, which also bound the work per start position.
// An apostrophe is legal inside the local part, but not as its first character,
// so a quote around the address ('maria@acme.example') stays outside the span.
const LOCAL = String.raw`[A-Za-z0-9._%+-][A-Za-z0-9._%+'-]{0,63}`
const LABEL = String.raw`[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?`
const EMAIL = new RegExp(
  String.raw`(?<![A-Za-z0-9._%+-])${LOCAL}@(?:${LABEL}\.){1,30}[A-Za-z]{2,24}(?![A-Za-z0-9-])`,
  'g',
)

export const emailDetector: Detector = {
  name: 'email',
  detect: (text) => [...text.matchAll(EMAIL)].map((m) => regexSpan(m.index, m.index + m[0].length, 'EMAIL')),
}
