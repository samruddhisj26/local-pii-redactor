import { describe, expect, it } from 'vitest'
import { toRow } from './entityRows'

describe('toRow', () => {
  it('keeps the WordPiece text and index of a raw token', () => {
    expect(toRow({ entity: 'I-PER', score: 0.99, index: 4, word: '##son' })).toEqual({
      text: '##son',
      label: 'I-PER',
      score: 0.99,
      index: 4,
    })
  })

  it('uses entity_group as the label and has no index for a group', () => {
    expect(toRow({ entity_group: 'ORG', score: 0.9, word: 'Acme Corp' })).toEqual({
      text: 'Acme Corp',
      label: 'ORG',
      score: 0.9,
      index: null,
    })
  })
})
