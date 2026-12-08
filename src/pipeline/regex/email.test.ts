import { describe, expect, it } from 'vitest'
import { emailDetector } from './email.ts'

const found = (text: string) => emailDetector.detect(text).map((s) => text.slice(s.start, s.end))

describe('emailDetector', () => {
  it('finds a plain address', () => {
    expect(found('mail maria@acme.com now')).toEqual(['maria@acme.com'])
  })

  it('finds an address with dots, a plus tag and a multi-part domain', () => {
    expect(found('Write to john.doe+news@sub.example.co.uk, thanks')).toEqual(['john.doe+news@sub.example.co.uk'])
  })

  it('finds an address with a hyphenated domain in running text', () => {
    expect(found('Please write to Daniel Reyes at daniel.reyes@acme-corp.com about it.')).toEqual([
      'daniel.reyes@acme-corp.com',
    ])
  })

  it('leaves out the full stop that ends a sentence and the brackets around the address', () => {
    expect(found('Email (a_b-c%d@x-y.org).')).toEqual(['a_b-c%d@x-y.org'])
  })

  it('finds upper-case addresses and several addresses', () => {
    expect(found('JOHN@EXAMPLE.COM; jane@example.org')).toEqual(['JOHN@EXAMPLE.COM', 'jane@example.org'])
  })

  it('keeps an apostrophe inside the local part', () => {
    expect(found("john.o'brien@ex.com")).toEqual(["john.o'brien@ex.com"])
  })

  it('does not pull an opening single quote into the span', () => {
    expect(found("Write to 'maria@acme.example' today")).toEqual(['maria@acme.example'])
  })

  it('reports type EMAIL, source regex and score 1', () => {
    const [span] = emailDetector.detect('a@bc.de')
    expect(span).toEqual({ start: 0, end: 7, type: 'EMAIL', source: 'regex', score: 1 })
  })

  it.each([
    ['a handle without a local part', 'follow @maria on social'],
    ['a host without a dot', 'user@localhost'],
    ['a one-letter top-level domain', 'name@domain.c'],
    ['a domain that is only numbers', 'price 5@3.50 each'],
    ['an @ with spaces around it', 'a @ b.com'],
    ['no @ at all', 'foo.bar.baz'],
    ['two @ in a row', 'a@@b.com'],
  ])('does not match %s', (_label, text) => {
    expect(found(text)).toEqual([])
  })
})
