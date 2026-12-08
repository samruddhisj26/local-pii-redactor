import { describe, expect, it } from 'vitest'
import { redact } from './redact.ts'
import { restore } from './restore.ts'
import { emptySession } from './session.ts'
import { spansFor } from './spansFor.ts'

const sessionOf = (text: string, wanted: Parameters<typeof spansFor>[1]) => redact(text, spansFor(text, wanted), emptySession()).session

describe('restore', () => {
  const session = sessionOf('Ann works at Acme', [['Ann', 'PERSON'], ['Acme', 'ORG']])

  it('swaps placeholders in any text, repeated and reordered', () => {
    const reply = 'Dear [PERSON_1], [ORG_1] thanks [PERSON_1]. Cc [ORG_1].'
    expect(restore(reply, session)).toEqual({ restoredText: 'Dear Ann, Acme thanks Ann. Cc Acme.', replaced: 4, unknown: [] })
  })

  it('leaves placeholders that are not in the session alone and reports each once, in order', () => {
    const result = restore('[PERSON_2] met [PERSON_1] and [PERSON_2] and [ORG_9]', session)
    expect(result.restoredText).toBe('[PERSON_2] met Ann and [PERSON_2] and [ORG_9]')
    expect(result.replaced).toBe(1)
    expect(result.unknown).toEqual(['[PERSON_2]', '[ORG_9]'])
  })

  it('does not expand placeholder-shaped text inside an original a second time', () => {
    const tricky = sessionOf('[ORG_1] is odd, Ann', [['Ann', 'PERSON']])
    const withTrap = { ...tricky, originalByPlaceholder: { ...tricky.originalByPlaceholder, '[PERSON_1]': 'x [ORG_1] y', '[ORG_1]': 'LEAK' } }
    expect(restore('[PERSON_1]', withTrap).restoredText).toBe('x [ORG_1] y')
  })

  it('inserts originals literally, even with $ patterns in them', () => {
    const dollars = sessionOf('cost $& $1', [['$& $1', 'MISC']])
    expect(restore('[MISC_1]!', dollars).restoredText).toBe('$& $1!')
  })

  it('returns text without placeholders unchanged', () => {
    expect(restore('nothing to do', session)).toEqual({ restoredText: 'nothing to do', replaced: 0, unknown: [] })
  })

  it('treats everything as unknown for an empty session', () => {
    expect(restore('[PERSON_1]', emptySession())).toEqual({ restoredText: '[PERSON_1]', replaced: 0, unknown: ['[PERSON_1]'] })
  })

  it('does not look up names on the Object prototype', () => {
    expect(restore('[PERSON_1] constructor', session).restoredText).toBe('Ann constructor')
  })

  it('still restores a literal that equals an issued placeholder: it cannot be told apart from a generated one', () => {
    const first = redact('Maria hi', spansFor('Maria hi', [['Maria', 'PERSON']]), emptySession())
    const text = 'Literal [PERSON_1] vs Maria again'
    const second = redact(text, spansFor(text, [['Maria', 'PERSON']]), first.session)
    expect(second.redactedText).toBe('Literal [PERSON_1] vs [PERSON_2] again')
    expect(restore(second.redactedText, second.session).restoredText).toBe('Literal Maria vs Maria again')
  })
})
