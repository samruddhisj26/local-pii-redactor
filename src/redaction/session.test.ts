import { describe, expect, it } from 'vitest'
import { emptySession, entityKey, startAssigning } from './session.ts'

describe('entityKey', () => {
  it('ignores case, outer whitespace and runs of inner whitespace', () => {
    expect(entityKey('PERSON', '  Maria \n Okafor ')).toBe(entityKey('PERSON', 'maria okafor'))
  })

  it('keeps types apart', () => {
    expect(entityKey('PERSON', 'Jordan')).not.toBe(entityKey('LOCATION', 'Jordan'))
  })

  it('is case sensitive for API keys, because two keys differing only in case are two secrets', () => {
    expect(entityKey('API_KEY', 'sk-AbC')).not.toBe(entityKey('API_KEY', 'sk-abc'))
  })
})

describe('startAssigning', () => {
  it('numbers per type from 1 and reuses the placeholder for the same entity', () => {
    const batch = startAssigning(emptySession(), [])
    const placeholders = [
      batch.assign('PERSON', 'Ann'),
      batch.assign('ORG', 'Acme'),
      batch.assign('PERSON', 'Bo'),
      batch.assign('PERSON', 'ANN'),
    ]
    expect(placeholders).toEqual(['[PERSON_1]', '[ORG_1]', '[PERSON_2]', '[PERSON_1]'])
    expect(batch.finish().originalByPlaceholder['[PERSON_1]']).toBe('Ann')
  })

  it('returns a new session and leaves the one it was given alone', () => {
    const before = startAssigning(emptySession(), ['[ORG_4]'])
    before.assign('PERSON', 'Zed')
    const start = before.finish()
    const snapshot = structuredClone(start)
    const batch = startAssigning(start, ['[PERSON_9]'])
    batch.assign('PERSON', 'Ann')
    batch.assign('PERSON', 'Zed')
    expect(batch.finish()).not.toBe(start)
    expect(start).toEqual(snapshot)
  })

  it('skips reserved numbers', () => {
    const batch = startAssigning(emptySession(), ['[PERSON_1]', '[PERSON_3]'])
    expect([batch.assign('PERSON', 'Ann'), batch.assign('PERSON', 'Bo'), batch.assign('PERSON', 'Cy')]).toEqual([
      '[PERSON_2]',
      '[PERSON_4]',
      '[PERSON_5]',
    ])
  })

  it('gives a known entity a fresh number when its placeholder is written literally in the input, and keeps the old one restorable', () => {
    const first = startAssigning(emptySession(), [])
    first.assign('PERSON', 'Maria')
    const batch = startAssigning(first.finish(), ['[PERSON_1]'])
    expect(batch.assign('PERSON', 'maria')).toBe('[PERSON_2]')
    expect(batch.assign('PERSON', 'Maria')).toBe('[PERSON_2]')
    const session = batch.finish()
    expect(session.originalByPlaceholder).toEqual({ '[PERSON_1]': 'Maria', '[PERSON_2]': 'Maria' })
    expect(startAssigning(session, []).assign('PERSON', 'Maria')).toBe('[PERSON_2]')
  })
})
