import { describe, expect, it } from 'vitest'
import contactPersonOrg from './fixtures/contact-person-org.json'
import okafor from './fixtures/okafor.json'
import orgThenPersonB from './fixtures/org-then-person-b.json'
import orgThenPersonI from './fixtures/org-then-person-i.json'
import personThenOrg from './fixtures/person-then-org.json'
import splitNameFromHeader from './fixtures/split-name-from-header.json'
import splitNameGreeting from './fixtures/split-name-greeting.json'
import { tokensToSpans } from './nerSpans.ts'
import type { RawToken } from './rawToken.ts'

const summary = (text: string, tokens: RawToken[]) =>
  tokensToSpans(text, tokens).spans.map((s) => [text.slice(s.start, s.end), s.type] as const)

// These fixtures hold the model's real answers. In these the given name
// is B-PER and every labelled piece of the surname is I-ORG (or I-LOC/I-MISC mixed in).
describe('PERSON then ORG with an I- tag: one name the model typed twice', () => {
  it('joins a greeting', () => {
    expect(summary(splitNameGreeting.text, splitNameGreeting.tokens)).toEqual([['Sanvi Jadhao', 'PERSON']])
  })

  it('joins a name in a From: header and leaves the address to the email detector', () => {
    expect(summary(splitNameFromHeader.text, splitNameFromHeader.tokens)).toEqual([['Sanvi Jadhao', 'PERSON']])
  })

  it('gives the merged span offsets that slice back to exactly the name', () => {
    for (const { text, tokens } of [splitNameGreeting, splitNameFromHeader]) {
      const [name] = tokensToSpans(text, tokens).spans
      expect(name.type).toBe('PERSON')
      expect(text.slice(name.start, name.end)).toMatch(/^\S+ \S+$/)
    }
  })
})

describe('cases the cross-word rule must not or does not change', () => {
  it('keeps a person and an organisation apart when words lie between them', () => {
    expect(summary(okafor.text, okafor.tokens)).toEqual([
      ['Maria Okafor', 'PERSON'],
      ['Daniel Reyes', 'PERSON'],
      ['Acme Corp', 'ORG'],
      ['Lisbon', 'LOCATION'],
    ])
  })

  it('keeps an organisation that starts with B- apart from the person before it', () => {
    // "Maria Okafor" (PER) then "Google" (B-ORG) with no word between: the model saw a new entity start.
    expect(summary(personThenOrg.text, personThenOrg.tokens)).toEqual([
      ['Maria Okafor', 'PERSON'],
      ['Google', 'ORG'],
    ])
  })

  it('leaves a run the model already typed as one ORG alone', () => {
    // The model calls "Daniel Reyes Acme Corp" all ORG, so there is nothing to merge. Known miss: the person is labelled an organisation.
    expect(summary(contactPersonOrg.text, contactPersonOrg.tokens)).toEqual([['Daniel Reyes Acme Corp', 'ORG']])
  })
})

describe('ORG then PERSON', () => {
  it('merges when the person word carries an I- tag, and the larger summed score names the type', () => {
    // Known cost: "Acme Corp Daniel" is ORG, then "Reyes" is I-PER with no gap, so the person is absorbed.
    expect(summary(orgThenPersonI.text, orgThenPersonI.tokens)).toEqual([['Acme Corp Daniel Reyes', 'ORG']])
  })

  it('keeps them apart when the person starts with B-', () => {
    expect(summary(orgThenPersonB.text, orgThenPersonB.tokens)).toEqual([
      ['Google', 'ORG'],
      ['Daniel Reyes', 'PERSON'],
    ])
  })
})
