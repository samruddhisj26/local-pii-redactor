import { describe, expect, it } from 'vitest'
import { apiKeyDetector } from './apiKey.ts'

const found = (text: string) => apiKeyDetector.detect(text).map((s) => text.slice(s.start, s.end))

// Every value here is made up. The shapes follow each vendor's documented format.
// Vendor prefixes are joined on at run time so secret scanners that read this
// file do not mistake the made-up values for leaked keys.
const MATCHING_KEYS = [
  ['an OpenAI style key', 'sk-proj-AbCdEfGh1234567890AbCdEfGh12'],
  ['an Anthropic style key', 'sk-ant-api03-AbCdEfGh1234IjKlMnOpQrSt'],
  ['a GitHub personal token', 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'],
  ['a GitHub fine-grained token', 'github_pat_' + '11ABCDEFG0abcdefghijkl_AbCdEfGhIjKlMnOp'],
  ['an AWS access key id', 'AKIA' + 'IOSFODNN7EXAMPLE'],
  ['a Slack bot token', 'xoxb-' + '1234567890-abcdefghijklmno'],
  ['a Google API key', 'AIza' + 'SyA1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q'],
  ['a Stripe secret key', 'sk_live_' + 'AbCdEfGh1234567890AbCdEf'],
  ['a JWT', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcDEF123_-xyz789'],
] as const

describe('apiKeyDetector matches', () => {
  it.each(MATCHING_KEYS)('%s', (_label, key) => {
    expect(found(`token=${key} end`)).toEqual([key])
  })

  it('finds a key in quotes and one at the start of the text', () => {
    expect(found(`"${MATCHING_KEYS[0][1]}"`)).toEqual([MATCHING_KEYS[0][1]])
    expect(found(`${MATCHING_KEYS[4][1]} is the id`)).toEqual([MATCHING_KEYS[4][1]])
  })

  it('reports type API_KEY from source regex', () => {
    expect(apiKeyDetector.detect(MATCHING_KEYS[4][1])).toEqual([
      { start: 0, end: 20, type: 'API_KEY', source: 'regex', score: 1 },
    ])
  })
})

describe('apiKeyDetector does not match', () => {
  it.each([
    ['a short sk- value', 'sk-12'],
    ['a hyphenated word that happens to start with sk-', 'sk-learn-is-a-very-popular-library'],
    ['sk- inside a longer word', 'task-management-dashboard-overview-2024'],
    ['a short ghp_ value', 'ghp_short'],
    ['a short AKIA value', 'AKIA1234'],
    ['a lower-case AWS id', 'akiaiosfodnn7example'],
    ['a git commit hash', '3f786850e387550fdab836ed7e6dc881de23001b'],
    ['a UUID', '123e4567-e89b-12d3-a456-426614174000'],
    ['a JWT header on its own', 'eyJhbGciOiJIUzI1NiJ9'],
    ['a short AIza value', 'AIzaShort'],
    ['a plain sentence', 'Please keep the key safe and tell nobody.'],
    ['a base64 blob without dots', 'SGVsbG8gd29ybGQsIHRoaXMgaXMgYSBsb25nIGJhc2U2NCBzdHJpbmc='],
  ])('%s', (_label, text) => {
    expect(found(text)).toEqual([])
  })
})
