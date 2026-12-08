/** A slice of the original text, `end` exclusive. Chunks are contiguous and cover the whole text. */
export interface TextChunk {
  start: number
  end: number
}

type CountTokens = (text: string) => number

interface Piece extends TextChunk {
  tokens: number
}

// Where a long text may be cut, best place first. Each cut goes AFTER the
// match, so the whitespace stays with the text before it and every piece
// starts at a real word. The patterns are linear: no nested quantifiers.
const CUT_POINTS: readonly RegExp[] = [
  /\r?\n[ \t\r]*\n\s*/g, // paragraph break: a blank line
  /[.!?…]["'”’)\]]*\s+/g, // sentence end
  /\s+/g, // any whitespace
]

/**
 * Splits text into chunks of at most `budget` tokens, cutting at paragraph
 * breaks when it can, else sentence ends, else spaces, else (a string with no
 * spaces at all) between characters. Nothing is dropped: a sentence longer
 * than the budget is split further instead of being skipped.
 *
 * `countTokens` is the model tokenizer's count WITHOUT the [CLS] and [SEP]
 * markers. Counts are added up per piece, which is exact here because BERT
 * tokenizes each whitespace-separated word on its own, and every cut falls on
 * whitespace (except the last-resort character split). The caller keeps
 * `budget` below the model's 512 to leave room for the two markers.
 */
export function splitIntoChunks(text: string, countTokens: CountTokens, budget: number): TextChunk[] {
  if (text === '') return []
  const whole = { start: 0, end: text.length }
  const pieces = fit(text, whole, countTokens(text), 0, countTokens, budget)
  return packPieces(pieces, budget)
}

/** Cuts a range into pieces that each fit, trying the cut points from best to worst. */
function fit(text: string, range: TextChunk, tokens: number, level: number, countTokens: CountTokens, budget: number): Piece[] {
  if (tokens <= budget) return [{ ...range, tokens }]
  if (level >= CUT_POINTS.length) return splitByCharacters(text, range, countTokens, budget)

  const parts = cutAt(text, range, CUT_POINTS[level])
  if (parts.length === 1) return fit(text, range, tokens, level + 1, countTokens, budget)
  return parts.flatMap((part) =>
    fit(text, part, countTokens(text.slice(part.start, part.end)), level + 1, countTokens, budget),
  )
}

function cutAt(text: string, range: TextChunk, cutPoint: RegExp): TextChunk[] {
  const parts: TextChunk[] = []
  let partStart = range.start
  for (const match of text.slice(range.start, range.end).matchAll(cutPoint)) {
    const cut = range.start + match.index + match[0].length
    if (cut >= range.end) break
    parts.push({ start: partStart, end: cut })
    partStart = cut
  }
  parts.push({ start: partStart, end: range.end })
  return parts
}

/** Last resort for a run with no whitespace: the longest prefix that fits, repeatedly. */
function splitByCharacters(text: string, range: TextChunk, countTokens: CountTokens, budget: number): Piece[] {
  const pieces: Piece[] = []
  let start = range.start
  while (start < range.end) {
    // Binary search: the longest end whose text still fits (counts only grow with length).
    let low = start + 1
    let high = range.end
    while (low < high) {
      const middle = (low + high + 1) >>> 1
      if (countTokens(text.slice(start, middle)) <= budget) low = middle
      else high = middle - 1
    }
    let end = low
    // Never cut between the two halves of a surrogate pair (an emoji).
    if (end < range.end && isHighSurrogate(text.charCodeAt(end - 1)) && end - 1 > start) end -= 1
    pieces.push({ start, end, tokens: countTokens(text.slice(start, end)) })
    start = end
  }
  return pieces
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff
}

/** Greedily joins neighbouring pieces while their token counts still fit. */
function packPieces(pieces: Piece[], budget: number): TextChunk[] {
  const chunks: Piece[] = []
  for (const piece of pieces) {
    const last = chunks[chunks.length - 1]
    if (last && last.tokens + piece.tokens <= budget) {
      chunks[chunks.length - 1] = { start: last.start, end: piece.end, tokens: last.tokens + piece.tokens }
    } else {
      chunks.push(piece)
    }
  }
  return chunks.map(({ start, end }) => ({ start, end }))
}
