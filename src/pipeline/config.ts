// Settings someone might reasonably want to change, in one place.

// The model detects MISC, but the result leaves it out. MISC covers things
// like nationalities ("French"), events ("Olympics") and products, which are
// usually not personal data, so redacting them would mostly add noise.
// Set to true to see them (and to redact them in the later phases).
export const REPORT_MISC_SPANS = false

// Most tokens (not counting [CLS] and [SEP]) given to the model at once.
// The model reads 512 including those two markers and silently drops the rest,
// which would leave the end of a long text unchecked. 400 leaves a wide margin
// for any difference between how a chunk is counted and how it is fed in.
export const CHUNK_TOKEN_BUDGET = 400
