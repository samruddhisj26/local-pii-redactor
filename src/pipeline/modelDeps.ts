import type { DetectDeps } from './detect.ts'
import type { RawToken } from './rawToken.ts'

// Just the parts of the library's token-classification pipeline we use.
// Spelled out here so this file does not depend on the library's heavy types.
export interface TokenClassifier {
  (text: string, options: { ignore_labels: string[] }): Promise<RawToken[]>
  tokenizer: (text: string, options: { add_special_tokens: boolean }) => { input_ids: { dims: number[] } }
}

/**
 * Connects the library's pipeline to what detectPii asks for. The worker and
 * the Node check script both call this, so they measure and classify the same way.
 */
export function makeDetectDeps(classifier: TokenClassifier): DetectDeps {
  return {
    // The tokenizer's own count, without truncation, so this is what the model would really see.
    countTokens: (text) => classifier.tokenizer(text, { add_special_tokens: false }).input_ids.dims[1],

    // ignore_labels: [] keeps the O tokens. Without them an index gap could mean
    // "labelled O" or "dropped", and alignment could not tell them apart.
    classify: async (text) => {
      const tokens = await classifier(text, { ignore_labels: [] })
      // Copied field by field: the library's types promise start/end offsets that its code never sets.
      return tokens.map(({ entity, score, index, word }) => ({ entity, score, index, word }))
    },
  }
}
