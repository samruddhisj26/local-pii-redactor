import type { SpanType } from '../pipeline/span.ts'

// The class names are written out in full (not built from strings) so that
// Tailwind can see them when it scans the source.
export const SPAN_TYPE_STYLES: Record<SpanType, { label: string; colorClass: string }> = {
  PERSON: { label: 'Person', colorClass: 'bg-type-person' },
  ORG: { label: 'Organisation', colorClass: 'bg-type-org' },
  LOCATION: { label: 'Location', colorClass: 'bg-type-location' },
  MISC: { label: 'Misc', colorClass: 'bg-type-misc' },
  EMAIL: { label: 'Email', colorClass: 'bg-type-email' },
  PHONE: { label: 'Phone', colorClass: 'bg-type-phone' },
  IP_ADDRESS: { label: 'IP address', colorClass: 'bg-type-ip' },
  API_KEY: { label: 'API key', colorClass: 'bg-type-api-key' },
  CREDIT_CARD: { label: 'Card number', colorClass: 'bg-type-card' },
}
