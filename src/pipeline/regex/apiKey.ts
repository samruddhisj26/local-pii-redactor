import { regexSpan, type Detector } from './detector.ts'

interface KeyPattern {
  name: string
  regex: RegExp
  // For prefixes that are also ordinary words: "sk-learn-is-a-popular-library"
  // has the prefix but no digit, and real keys are random enough to contain one.
  accepts?: (matched: string) => boolean
}

const hasDigit = (matched: string) => /\d/.test(matched)

// Well-known prefixes. Each pattern starts at the beginning of a run
// (the lookbehind) and has an upper bound on its length (see detector.ts).
const KEY_PATTERNS: readonly KeyPattern[] = [
  { name: 'sk- (OpenAI, Anthropic)', regex: /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{20,200}(?![A-Za-z0-9_-])/g, accepts: hasDigit },
  { name: 'GitHub token', regex: /(?<![A-Za-z0-9_])gh[pousr]_[A-Za-z0-9]{36,255}(?![A-Za-z0-9_])/g },
  { name: 'GitHub fine-grained token', regex: /(?<![A-Za-z0-9_])github_pat_[A-Za-z0-9_]{22,255}(?![A-Za-z0-9_])/g },
  { name: 'AWS access key id', regex: /(?<![A-Za-z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Za-z0-9])/g },
  { name: 'Slack token', regex: /(?<![A-Za-z0-9])xox[abposr]?-[A-Za-z0-9-]{10,200}(?![A-Za-z0-9-])/g },
  { name: 'Google API key', regex: /(?<![A-Za-z0-9_-])AIza[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])/g },
  { name: 'Stripe key', regex: /(?<![A-Za-z0-9_])[sr]k_(?:live|test)_[A-Za-z0-9]{16,200}(?![A-Za-z0-9_])/g },
  // A JWT is three base64url parts; the first two are JSON, which always starts "eyJ" ({" encoded).
  {
    name: 'JWT',
    regex: /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{5,2000}\.eyJ[A-Za-z0-9_-]{5,2000}\.[A-Za-z0-9_-]{5,2000}(?![A-Za-z0-9_-])/g,
  },
]

export const apiKeyDetector: Detector = {
  name: 'api key',
  detect: (text) =>
    KEY_PATTERNS.flatMap(({ regex, accepts }) =>
      [...text.matchAll(regex)]
        .filter((match) => !accepts || accepts(match[0]))
        .map((match) => regexSpan(match.index, match.index + match[0].length, 'API_KEY')),
    ),
}
