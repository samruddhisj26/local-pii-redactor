import { splitIntoChunks } from './chunking.ts'
import { CHUNK_TOKEN_BUDGET, REPORT_MISC_SPANS } from './config.ts'
import { mergeSpans } from './mergeSpans.ts'
import { tokensToSpans } from './nerSpans.ts'
import type { RawToken } from './rawToken.ts'
import { detectWithRegex } from './regex/index.ts'
import { shiftSpan, type Span } from './span.ts'

/** The two things the pipeline needs from the model, so it can be tested without one. */
export interface DetectDeps {
  /** Tokens the model would read for this text, not counting [CLS] and [SEP]. */
  countTokens: (text: string) => number
  /** The model's token labels for one chunk, INCLUDING the O tokens. */
  classify: (text: string) => Promise<RawToken[]>
}

export interface DetectOptions {
  chunkTokenBudget?: number
  reportMisc?: boolean
}

export interface DetectTimings {
  chunkingMs: number
  nerMs: number
  regexMs: number
  totalMs: number // includes merging, which is too small to time on its own
}

export interface DetectResult {
  spans: Span[]
  timings: DetectTimings
  chunkCount: number
  unreadableWords: number // words the model's vocabulary could not read, see locateWords.ts
  unplacedWords: number
}

/**
 * The whole detection, in four steps:
 * 1. split the text into chunks that fit the model
 * 2. run the model on each chunk and turn its tokens into character spans,
 *    moved by the chunk's start so they point into the original text
 * 3. run the regex detectors on the whole text
 * 4. merge everything into one sorted list without overlaps
 */
export async function detectPii(text: string, deps: DetectDeps, options: DetectOptions = {}): Promise<DetectResult> {
  const { chunkTokenBudget = CHUNK_TOKEN_BUDGET, reportMisc = REPORT_MISC_SPANS } = options
  const started = performance.now()

  const chunks = splitIntoChunks(text, deps.countTokens, chunkTokenBudget)
  const chunkingDone = performance.now()

  const nerSpans: Span[] = []
  let unreadableWords = 0
  let unplacedWords = 0
  for (const chunk of chunks) {
    const chunkText = text.slice(chunk.start, chunk.end)
    if (chunkText.trim() === '') continue // nothing to read, so do not spend a model run on it

    const result = tokensToSpans(chunkText, await deps.classify(chunkText))
    nerSpans.push(...result.spans.map((span) => shiftSpan(span, chunk.start)))
    unreadableWords += result.unreadableWords
    unplacedWords += result.unplacedWords
  }
  const nerDone = performance.now()

  const regexSpans = detectWithRegex(text)
  const regexDone = performance.now()

  const merged = mergeSpans([...nerSpans, ...regexSpans])
  const spans = reportMisc ? merged : merged.filter((span) => span.type !== 'MISC')

  return {
    spans,
    timings: {
      chunkingMs: chunkingDone - started,
      nerMs: nerDone - chunkingDone,
      regexMs: regexDone - nerDone,
      totalMs: performance.now() - started,
    },
    chunkCount: chunks.length,
    unreadableWords,
    unplacedWords,
  }
}
