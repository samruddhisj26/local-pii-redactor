import { mergeSpans } from '../mergeSpans.ts'
import type { Span } from '../span.ts'
import { regexSpan, type Detector } from './detector.ts'

// IPv4: four numbers from 0 to 255 without leading zeros. Not inside a longer
// dotted number ("1.2.3.4.5") or after a letter ("v1.2.3.4").
const OCTET = String.raw`(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)`
const IPV4 = new RegExp(String.raw`(?<![\w.])${OCTET}(?:\.${OCTET}){3}(?!\w|\.\d)`, 'g')
const IPV4_EXACT = new RegExp(`^${OCTET}(?:\\.${OCTET}){3}$`)

// IPv6 is too irregular for one safe regex. A cheap pattern picks candidates
// (a run of hex digits, colons and dots that is not next to a letter), and
// isIpv6 decides. Most candidates (times, MAC addresses) are rejected there.
const IPV6_CANDIDATE = /(?<![\p{L}\p{N}:.])[0-9A-Fa-f:.]{2,45}(?![\p{L}\p{N}:])/gu

const HEX_GROUP = /^[0-9a-f]{1,4}$/i

function isIpv6(address: string): boolean {
  if (!address.includes(':') || !/[0-9a-f]/i.test(address)) return false

  // An IPv4 tail ("::ffff:192.0.2.1") stands for the last two groups.
  const lastColon = address.lastIndexOf(':')
  const tail = address.slice(lastColon + 1)
  let hexPart = address
  if (tail.includes('.')) {
    if (!IPV4_EXACT.test(tail)) return false
    hexPart = `${address.slice(0, lastColon + 1)}0:0`
  }

  // "::" stands for one or more groups of zeros and may appear once.
  const halves = hexPart.split('::')
  if (halves.length > 2) return false
  const groups = halves.flatMap((half) => (half === '' ? [] : half.split(':')))
  if (!groups.every((group) => HEX_GROUP.test(group))) return false
  return halves.length === 2 ? groups.length <= 7 : groups.length === 8
}

function ipv6Spans(text: string): Span[] {
  const spans: Span[] = []
  for (const match of text.matchAll(IPV6_CANDIDATE)) {
    // The class includes ".", so a full stop ending a sentence is part of the candidate.
    const address = match[0].replace(/\.+$/, '')
    if (isIpv6(address)) spans.push(regexSpan(match.index, match.index + address.length, 'IP_ADDRESS'))
  }
  return spans
}

export const ipAddressDetector: Detector = {
  name: 'ip address',
  // "::ffff:192.0.2.1" is found by both patterns; merging keeps the longer one.
  detect: (text) =>
    mergeSpans([
      ...[...text.matchAll(IPV4)].map((m) => regexSpan(m.index, m.index + m[0].length, 'IP_ADDRESS')),
      ...ipv6Spans(text),
    ]),
}
