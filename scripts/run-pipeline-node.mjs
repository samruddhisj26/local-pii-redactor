// Runs the whole detection pipeline (chunking, model, alignment, regex, merge)
// on the real model in Node, with the same code the worker runs. Node 22.18 or
// newer reads the .ts files directly by stripping their types.
//
// Node uses onnxruntime-node (native CPU code); the browser uses
// onnxruntime-web (WASM). Both run the same model file, so labels should agree,
// but this does NOT show browser behaviour, speed or memory.
//
// Usage: node scripts/run-pipeline-node.mjs
import { pipeline } from '@huggingface/transformers'
import { splitIntoChunks } from '../src/pipeline/chunking.ts'
import { CHUNK_TOKEN_BUDGET } from '../src/pipeline/config.ts'
import { detectPii } from '../src/pipeline/detect.ts'
import { makeDetectDeps } from '../src/pipeline/modelDeps.ts'
import { SAMPLE_TEXT } from '../src/model/sampleText.ts'
import { redact } from '../src/redaction/redact.ts'
import { restore } from '../src/redaction/restore.ts'
import { restoreExact } from '../src/redaction/restoreExact.ts'
import { emptySession } from '../src/redaction/session.ts'

const MODEL_MAX_TOKENS = 512

// About 760 tokens of filler, then a name near the very end. Without chunking
// the model never sees the last sentence.
const LONG_TEXT = [
  ...Array.from(
    { length: 30 },
    (_, i) =>
      `Section ${i + 1} of the quarterly report covers shipping volumes, warehouse capacity and supplier payments, and the committee asked for a short summary before the next planning meeting.`,
  ),
  'Finally, please forward everything to Priya Natarajan at Initech in Bangalore, or call her on +91 98765 43210.',
].join(' ')

const classifier = await pipeline('token-classification', 'Xenova/bert-base-NER', { dtype: 'q8', device: 'cpu' })
const deps = makeDetectDeps(classifier)
const tokensWithMarkers = (text) => classifier.tokenizer(text).input_ids.dims[1]

function printResult(label, text, result) {
  console.log(`\n=== ${label}: ${text.length} characters, ${result.chunkCount} chunk(s)`)
  console.log(`timings (ms): ${JSON.stringify(result.timings, (_, v) => (typeof v === 'number' ? Math.round(v) : v))}`)
  console.log(`unreadable words: ${result.unreadableWords}, unplaced words: ${result.unplacedWords}`)
  for (const span of result.spans) {
    const matched = text.slice(span.start, span.end)
    console.log(
      `${String(span.start).padStart(5)}-${String(span.end).padEnd(5)} ${span.type.padEnd(11)} ${span.source.padEnd(5)} ${span.score.toFixed(3)}  ${JSON.stringify(matched)}`,
    )
  }
}

// 1. The sample text the page starts with.
const sampleResult = await detectPii(SAMPLE_TEXT, deps)
printResult('sample text', SAMPLE_TEXT, sampleResult)

// Phase 4: placeholders, then back again.
const redaction = redact(SAMPLE_TEXT, sampleResult.spans, emptySession())
console.log(`\n=== redacted sample text\n${redaction.redactedText}`)
const restoredBySession = restore(redaction.redactedText, redaction.session)
console.log(
  `round trip: restoreExact === original: ${restoreExact(redaction.redactedText, redaction.replacements) === SAMPLE_TEXT}, ` +
    `restore(session) === original: ${restoredBySession.restoredText === SAMPLE_TEXT} ` +
    `(${restoredBySession.replaced} replaced, unknown: ${JSON.stringify(restoredBySession.unknown)})`,
)

// 2. A text longer than the model can read.
const wholeTextTokens = tokensWithMarkers(LONG_TEXT)
console.log(`\nlong text: ${wholeTextTokens} tokens including [CLS]/[SEP] (model limit ${MODEL_MAX_TOKENS})`)

// What the library alone does with it: the tokenizer truncates silently.
const unchunked = await classifier(LONG_TEXT, { ignore_labels: [] })
console.log(
  `library alone on the whole text: returns ${unchunked.length} tokens, last index ${unchunked.at(-1).index} ` +
    `(so the end of the text is never read)`,
)

const chunks = splitIntoChunks(LONG_TEXT, deps.countTokens, CHUNK_TOKEN_BUDGET)
const sizes = chunks.map((chunk) => tokensWithMarkers(LONG_TEXT.slice(chunk.start, chunk.end)))
console.log(`chunks: ${chunks.length}, real token counts with markers: ${sizes.join(', ')} (all must be <= ${MODEL_MAX_TOKENS})`)
if (sizes.some((size) => size > MODEL_MAX_TOKENS)) throw new Error('A chunk is over the model limit.')

printResult('long text', LONG_TEXT, await detectPii(LONG_TEXT, deps))
