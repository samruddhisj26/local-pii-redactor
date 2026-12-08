import { mergeSpans } from '../mergeSpans.ts'
import type { Span } from '../span.ts'
import { apiKeyDetector } from './apiKey.ts'
import { creditCardDetector } from './creditCard.ts'
import type { Detector } from './detector.ts'
import { emailDetector } from './email.ts'
import { ipAddressDetector } from './ipAddress.ts'
import { phoneDetector } from './phone.ts'

export const regexDetectors: readonly Detector[] = [
  emailDetector,
  phoneDetector,
  ipAddressDetector,
  creditCardDetector,
  apiKeyDetector,
]

/** Every regex detector on the whole text, sorted and without overlaps between detectors. */
export function detectWithRegex(text: string): Span[] {
  return mergeSpans(regexDetectors.flatMap((detector) => detector.detect(text)))
}
