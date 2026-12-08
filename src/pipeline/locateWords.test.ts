import { describe, expect, it } from 'vitest'
import emailInText from './fixtures/email-in-text.json'
import hyphenApostrophe from './fixtures/hyphen-apostrophe.json'
import nonAscii from './fixtures/non-ascii.json'
import okafor from './fixtures/okafor.json'
import repeatedName from './fixtures/repeated-name.json'
import unknownAndInvisible from './fixtures/unknown-and-invisible.json'
import whitespace from './fixtures/whitespace.json'
import { locateWords } from './locateWords.ts'
import type { RawToken } from './rawToken.ts'

const wordTexts = (text: string, tokens: RawToken[]) =>
  locateWords(text, tokens).words.map((word) => text.slice(word.start, word.end))

const token = (index: number, word: string): RawToken => ({ entity: 'O', score: 0.9, index, word })

describe('locateWords on real model output', () => {
  it('joins the pieces of a word, so "Okafor" ends after its last piece', () => {
    expect(wordTexts(okafor.text, okafor.tokens)).toEqual([
      'Maria', 'Okafor', 'emailed', 'Daniel', 'Reyes', 'from', 'Acme', 'Corp', 'in', 'Lisbon', '.',
    ])
  })

  it('maps every repeat of a name to its own occurrence, moving forward only', () => {
    const { words } = locateWords(repeatedName.text, repeatedName.tokens)
    const annaStarts = words.filter((w) => repeatedName.text.slice(w.start, w.end) === 'Anna').map((w) => w.start)
    const expected = [...repeatedName.text.matchAll(/Anna/g)].map((m) => m.index)
    expect(annaStarts).toEqual(expected)
    expect(expected).toHaveLength(3)
  })

  it('keeps hyphens and apostrophes as words of their own', () => {
    expect(wordTexts(hyphenApostrophe.text, hyphenApostrophe.tokens)).toContain('’')
    expect(wordTexts(hyphenApostrophe.text, hyphenApostrophe.tokens)).toContain('Brien')
  })

  it('places non-ASCII words', () => {
    expect(wordTexts(nonAscii.text, nonAscii.tokens)).toEqual([
      'José', 'Müller', '-', 'Łukasiewicz', 'visited', 'São', 'Paulo', 'with', 'Zoë', '.',
    ])
  })

  it('places words around an email address the model sees as many pieces', () => {
    const words = wordTexts(emailInText.text, emailInText.tokens)
    expect(words).toContain('daniel')
    expect(words).toContain('com')
    expect(words.at(-1)).toBe('.')
  })

  it('handles tabs, repeated spaces and line breaks between words', () => {
    expect(wordTexts(whitespace.text, whitespace.tokens)).toEqual([
      'Dear', 'Sam', 'Carter', ',', 'thanks', 'from', 'Berlin', '.',
    ])
  })

  it('steps over a word the tokenizer dropped and over characters it deleted', () => {
    // The emoji became [UNK] and is missing from the tokens (index 4 is skipped);
    // the zero-width space and soft hyphen were deleted from "John" and "Analise".
    const placement = locateWords(unknownAndInvisible.text, unknownAndInvisible.tokens)
    const words = placement.words.map((w) => unknownAndInvisible.text.slice(w.start, w.end))
    expect(words).toEqual(['Contact', 'Jo\u200bhn', 'Smith', 'or', 'Ana\u00adlise', 'Rey', 'today', '.'])
    expect(placement.unreadableWords).toBe(1)
    expect(placement.unplacedWords).toBe(0)
  })

  it('holds the invariant for every fixture: a word spans only its own letters', () => {
    const fixtures = [okafor, repeatedName, hyphenApostrophe, nonAscii, emailInText, unknownAndInvisible, whitespace]
    for (const { text, tokens } of fixtures) {
      const { words, unplacedWords } = locateWords(text, tokens)
      expect(unplacedWords).toBe(0)
      let previousEnd = 0
      for (const word of words) {
        const letters = word.tokens.map((t) => t.word.replace(/^##/, '')).join('')
        const sliced = text.slice(word.start, word.end).replace(/[\u200b\u00ad]/g, '')
        expect(sliced).toBe(letters)
        expect(word.start).toBeGreaterThanOrEqual(previousEnd)
        previousEnd = word.end
      }
    }
  })
})

describe('locateWords when a token cannot be matched', () => {
  it('reports a word that is not in the text and still places the words after it', () => {
    const text = 'John met Smith'
    const tokens = [token(1, 'John'), token(2, 'met'), token(3, 'qqq'), token(4, 'Smith')]
    const placement = locateWords(text, tokens)
    expect(placement.unplacedWords).toBe(1)
    expect(placement.words.map((w) => text.slice(w.start, w.end))).toEqual(['John', 'met', 'Smith'])
  })

  it('resynchronises when the tokenizer changed a character it did not delete', () => {
    // The tokenizer saw "Smith" where the text has a stray "X" before it.
    const text = 'John met X Smith'
    const tokens = [token(1, 'John'), token(2, 'met'), token(3, 'Smith')]
    const placement = locateWords(text, tokens)
    expect(placement.unplacedWords).toBe(0)
    expect(placement.words.map((w) => text.slice(w.start, w.end))).toEqual(['John', 'met', 'Smith'])
  })

  it('does not glue pieces across whitespace', () => {
    const placement = locateWords('Ok af', [token(1, 'Ok'), token(2, '##af')])
    expect(placement.words).toEqual([])
    expect(placement.unplacedWords).toBe(1)
  })

  it('skips a whole dropped word, not just up to the next space', () => {
    // Tokens 1 and 3 are present; token 2 (an unknown word) is missing.
    const text = 'a 😀x, b'
    const tokens = [token(1, 'a'), token(3, ','), token(4, 'b')]
    const placement = locateWords(text, tokens)
    expect(placement.unreadableWords).toBe(1)
    expect(placement.words.map((w) => text.slice(w.start, w.end))).toEqual(['a', ',', 'b'])
  })

  it('returns nothing for no tokens', () => {
    expect(locateWords('some text', [])).toEqual({ words: [], unreadableWords: 0, unplacedWords: 0 })
  })
})
