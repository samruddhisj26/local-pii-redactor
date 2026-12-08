import type { Replacement } from './redact.ts'

/**
 * Undoes ONE redaction exactly, using the offsets and originals that redact
 * returned. It never looks at placeholder-shaped text, so literal placeholders
 * that were in the input come back as they were.
 */
export function restoreExact(redactedText: string, replacements: readonly Replacement[]): string {
  const pieces: string[] = []
  let cursor = 0
  for (const { start, end, original } of replacements) {
    pieces.push(redactedText.slice(cursor, start), original)
    cursor = end
  }
  pieces.push(redactedText.slice(cursor))
  return pieces.join('')
}
