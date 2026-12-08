import { describe, expect, it } from 'vitest'
import { emptySession, startAssigning } from '../redaction/session.ts'
import { mappingRows } from './mappingRows.ts'

describe('mappingRows', () => {
  it('has no rows for an empty session', () => {
    expect(mappingRows(emptySession())).toEqual([])
  })

  it('has one row per entity, in the order the placeholders were issued', () => {
    const assigner = startAssigning(emptySession(), [])
    assigner.assign('PERSON', 'Ann Lee')
    assigner.assign('EMAIL', 'ann@x.example')
    assigner.assign('PERSON', 'Bo Chan')
    expect(mappingRows(assigner.finish())).toEqual([
      { placeholders: ['[PERSON_1]'], original: 'Ann Lee' },
      { placeholders: ['[EMAIL_1]'], original: 'ann@x.example' },
      { placeholders: ['[PERSON_2]'], original: 'Bo Chan' },
    ])
  })

  it('shows one entity that holds two placeholders as one row', () => {
    // Ann gets [PERSON_1]; a later text contains "[PERSON_1]" literally, so Ann gets a new number.
    const first = startAssigning(emptySession(), [])
    first.assign('PERSON', 'Ann Lee')
    const second = startAssigning(first.finish(), ['[PERSON_1]'])
    second.assign('PERSON', 'Ann Lee')
    expect(mappingRows(second.finish())).toEqual([{ placeholders: ['[PERSON_1]', '[PERSON_2]'], original: 'Ann Lee' }])
  })

  it('keeps two types with the same text apart', () => {
    const assigner = startAssigning(emptySession(), [])
    assigner.assign('PERSON', 'Jordan')
    assigner.assign('LOCATION', 'Jordan')
    expect(mappingRows(assigner.finish())).toHaveLength(2)
  })
})
