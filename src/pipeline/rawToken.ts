/**
 * One WordPiece token with its predicted label, as the library returns it
 * with aggregation_strategy 'none'. The library gives no character offsets.
 */
export interface RawToken {
  entity: string // "B-PER", "I-ORG", or "O" (outside any entity)
  score: number // probability of that label
  index: number // position in the tokenised sequence, [CLS] is 0
  word: string // the piece; continuation pieces start with "##"
}
