import type { Entity } from '../worker/protocol'

/** One table row, the same shape for raw tokens and grouped entities. */
export interface EntityRow {
  text: string // WordPiece token such as "##son", or a grouped word
  label: string // "B-PER" for raw tokens, "PER" for groups
  score: number
  index: number | null // only raw tokens have one
}

export function toRow(entity: Entity): EntityRow {
  if ('entity_group' in entity) {
    return { text: entity.word, label: entity.entity_group, score: entity.score, index: null }
  }
  return { text: entity.word, label: entity.entity, score: entity.score, index: entity.index }
}
