import type { RawToken } from './rawToken.ts'

/** One word of the text with the model tokens (pieces) that made it up. `end` is exclusive. */
export interface PlacedWord {
  start: number
  end: number
  tokens: RawToken[]
}

export interface Placement {
  words: PlacedWord[]
  /** Words the model never saw: the tokenizer turned them into [UNK], which the library drops from its output. */
  unreadableWords: number
  /** Words the model returned that could not be found in the text, so nothing can be reported for them. */
  unplacedWords: number
}

// If a word is not where we expect it, look at the next few words of the
// text before giving up. Small on purpose: a wrong match here is worse than a miss.
const MAX_RESYNC_SKIPS = 3

// What the BERT tokenizer deletes before it splits (control and format
// characters such as the zero-width space and the soft hyphen). Tab, line
// feed and carriage return are whitespace to it, not deleted.
const DELETED_BY_TOKENIZER = /^(?![\t\n\r])[\p{Cc}\p{Cf}\p{Cn}\p{Co}]$/u
const WHITESPACE = /^\s$/u
// BERT splits every punctuation character and every CJK ideograph into its
// own word. Its "punctuation" includes all ASCII symbols, such as $ + < = >.
const OWN_WORD = /^(?:[\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e\p{P}]|\p{Script=Han})$/u

/**
 * Finds where each word of the model's output sits in the original text.
 *
 * The library gives no character offsets, so we walk the tokens in index
 * order with a cursor that only moves forward. That is what makes a repeated
 * name map to the right occurrence: each search starts where the last word
 * ended, so it can never land on an earlier copy.
 *
 * Pieces are glued into words first ("Ok" + "##af" + "##or" = "Okafor"),
 * because the cursor must find the whole word at once. Three things make a
 * word differ from the text, and each one is handled without losing the
 * words after it:
 *
 * - Deleted characters (zero-width space, soft hyphen) are in the text but not
 *   in the pieces. They are skipped while matching, and stay inside the span.
 * - A dropped [UNK] word is missing from the tokens, which shows as a gap in
 *   `index`. The text still holds that word, so the cursor steps over exactly
 *   one word per missing index.
 * - Anything else that does not match (a character the tokenizer rewrote):
 *   the next few words of the text are tried, which re-synchronises the
 *   cursor; if none match, the word is counted as unplaced and the cursor
 *   stays where it was.
 */
export function locateWords(text: string, tokens: readonly RawToken[]): Placement {
  const words: PlacedWord[] = []
  let unreadableWords = 0
  let unplacedWords = 0
  let cursor = 0

  for (const { tokens: pieces, missingBefore } of groupPieces(tokens)) {
    unreadableWords += missingBefore
    for (let i = 0; i < missingBefore; i++) cursor = endOfWord(text, cursor)

    const letters = pieces.map((piece) => piece.word.replace(/^##/, '')).join('')
    const found = findWord(text, cursor, letters)
    if (!found) {
      unplacedWords += 1
      continue
    }
    words.push({ start: found.start, end: found.end, tokens: pieces })
    cursor = found.end
  }
  return { words, unreadableWords, unplacedWords }
}

interface PieceGroup {
  tokens: RawToken[]
  missingBefore: number // tokens missing between the previous word and this one
}

/** Joins "##" continuation pieces onto the piece before them, in index order. */
function groupPieces(tokens: readonly RawToken[]): PieceGroup[] {
  const groups: PieceGroup[] = []
  let previousIndex = 0 // [CLS] is index 0 and is never returned
  for (const token of [...tokens].sort((a, b) => a.index - b.index)) {
    const isNextPiece = token.index === previousIndex + 1
    if (token.word.startsWith('##') && isNextPiece && groups.length > 0) {
      groups[groups.length - 1].tokens.push(token)
    } else {
      groups.push({ tokens: [token], missingBefore: Math.max(0, token.index - previousIndex - 1) })
    }
    previousIndex = token.index
  }
  return groups
}

function findWord(text: string, from: number, letters: string): { start: number; end: number } | null {
  let attempt = from
  for (let skips = 0; skips <= MAX_RESYNC_SKIPS; skips++) {
    const start = skipBlank(text, attempt)
    const end = matchLetters(text, start, letters)
    if (end !== -1) return { start, end }
    if (start >= text.length) return null
    attempt = endOfWord(text, start)
  }
  return null
}

/** The end of `letters` if the text has them at `position` (ignoring deleted characters), else -1. */
function matchLetters(text: string, position: number, letters: string): number {
  let at = position
  for (const letter of letters) {
    at = skipWhile(text, at, isDeleted)
    if (text.codePointAt(at) !== letter.codePointAt(0)) return -1
    at += letter.length
  }
  return at
}

/** The end of the word that starts at (or after the whitespace at) `position`, as the tokenizer would split it. */
function endOfWord(text: string, position: number): number {
  let at = skipBlank(text, position)
  if (at >= text.length) return at
  if (OWN_WORD.test(characterAt(text, at))) return at + characterAt(text, at).length

  while (at < text.length) {
    const character = characterAt(text, at)
    if (isDeleted(character)) {
      at += character.length
    } else if (WHITESPACE.test(character) || OWN_WORD.test(character)) {
      break
    } else {
      at += character.length
    }
  }
  return at
}

const isDeleted = (character: string) => DELETED_BY_TOKENIZER.test(character)
const isBlank = (character: string) => isDeleted(character) || WHITESPACE.test(character)

/** True for "" and for text made only of whitespace and characters the tokenizer deletes. */
export const isBlankText = (text: string) => [...text].every(isBlank)

const skipBlank = (text: string, position: number) => skipWhile(text, position, isBlank)

function skipWhile(text: string, position: number, test: (character: string) => boolean): number {
  let at = position
  while (at < text.length && test(characterAt(text, at))) at += characterAt(text, at).length
  return at
}

/** One whole code point (so an emoji is not read as two halves). */
function characterAt(text: string, position: number): string {
  return String.fromCodePoint(text.codePointAt(position) ?? 0)
}
