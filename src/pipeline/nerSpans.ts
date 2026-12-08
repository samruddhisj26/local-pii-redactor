import { groupWordsIntoEntities } from './entitiesFromWords.ts'
import { locateWords } from './locateWords.ts'
import type { RawToken } from './rawToken.ts'
import type { Span, SpanType } from './span.ts'

// bert-base-NER's labels (config.json id2label) in our vocabulary.
const TAG_TO_TYPE: Record<string, SpanType> = {
  PER: 'PERSON',
  ORG: 'ORG',
  LOC: 'LOCATION',
  MISC: 'MISC',
}

export interface NerSpans {
  spans: Span[]
  unreadableWords: number // see Placement in locateWords.ts
  unplacedWords: number
}

/**
 * The model's tokens for `text` as character spans into `text`:
 * find each word in the text, then merge words into entities.
 * `tokens` must include the O tokens (ignore_labels: []), see locateWords.
 */
export function tokensToSpans(text: string, tokens: readonly RawToken[]): NerSpans {
  const { words, unreadableWords, unplacedWords } = locateWords(text, tokens)
  const spans: Span[] = []
  for (const { start, end, tag, score } of groupWordsIntoEntities(text, words)) {
    const type = TAG_TO_TYPE[tag]
    if (type) spans.push({ start, end, type, source: 'ner', score })
  }
  return { spans, unreadableWords, unplacedWords }
}
