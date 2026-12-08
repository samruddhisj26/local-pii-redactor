import { describe, expect, it } from 'vitest'
import { ipAddressDetector } from './ipAddress.ts'

const found = (text: string) => ipAddressDetector.detect(text).map((s) => text.slice(s.start, s.end))

describe('ipAddressDetector matches IPv4', () => {
  it('finds an address and leaves out the full stop after it', () => {
    expect(found('The server is 127.0.0.1.')).toEqual(['127.0.0.1'])
  })

  it('finds several addresses, including the extremes', () => {
    expect(found('10.0.0.1 and 8.8.8.8 and 255.255.255.255 and 0.0.0.0')).toEqual([
      '10.0.0.1', '8.8.8.8', '255.255.255.255', '0.0.0.0',
    ])
  })

  it('finds an address in brackets and after a colon', () => {
    expect(found('host=(192.168.10.24) ip:10.1.2.3')).toEqual(['192.168.10.24', '10.1.2.3'])
  })
})

describe('ipAddressDetector matches IPv6', () => {
  it.each([
    '2001:db8::1',
    '2001:0db8:85a3:0000:0000:8a2e:0370:7334',
    '::1',
    'fe80::1',
    '::ffff:192.0.2.1',
    '2001:db8:0:0:0:0:2:1',
  ])('%s', (address) => {
    expect(found(`addr ${address} ok`)).toEqual([address])
  })

  it('leaves out a full stop after the address', () => {
    expect(found('Try 2001:db8::1.')).toEqual(['2001:db8::1'])
  })
})

describe('ipAddressDetector does not match', () => {
  it.each([
    ['an octet above 255', '256.1.1.1'],
    ['all octets above 255', '999.999.999.999'],
    ['three parts', '1.2.3'],
    ['five parts', '1.2.3.4.5'],
    ['a version with a v', 'v1.2.3.4'],
    ['a version in words', 'version 10.4.1'],
    ['octets with leading zeros', '01.02.03.04'],
    ['a long last part', '192.168.1.100000'],
    ['a time', '10:30:15'],
    ['a MAC address', '00:1A:2B:3C:4D:5E'],
    ['a C++ scope', 'call std::vector here'],
    ['a name with a scope', 'Namespace::bar'],
    ['a ratio', 'ratio 16:9'],
    ['a lone pair of colons', 'a :: b'],
    ['a smiley', 'thanks :)'],
    ['a date', '12.05.2024'],
    ['too many IPv6 groups', '1:2:3:4:5:6:7:8:9'],
    ['a group longer than four digits', '12345::1'],
  ])('%s', (_label, text) => {
    expect(found(text)).toEqual([])
  })
})

describe('ipAddressDetector output', () => {
  it('reports type IP_ADDRESS from source regex', () => {
    expect(ipAddressDetector.detect('1.2.3.4')).toEqual([
      { start: 0, end: 7, type: 'IP_ADDRESS', source: 'regex', score: 1 },
    ])
  })
})
