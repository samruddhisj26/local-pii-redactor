import { placeholderPattern } from './placeholder.ts'
import type { Session } from './session.ts'

export interface Restoration {
  restoredText: string
  replaced: number // placeholders swapped, repeats counted each time
  unknown: string[] // placeholder-shaped text not in the session, each once, in order of appearance
}

/**
 * Swaps the session's placeholders for their originals in ANY text, for
 * example an AI tool's reply that repeats or reorders them. A placeholder the
 * session does not know is left as it is and reported.
 *
 * One pass: String.replace never rescans what it inserted, so an original that
 * itself looks like a placeholder is not expanded a second time.
 */
export function restore(text: string, session: Session): Restoration {
  let replaced = 0
  const unknown = new Set<string>()

  const restoredText = text.replace(placeholderPattern(), (shape) => {
    // Object.hasOwn, not `in`: a plain object also "has" names like "constructor".
    if (!Object.hasOwn(session.originalByPlaceholder, shape)) {
      unknown.add(shape)
      return shape
    }
    replaced++
    return session.originalByPlaceholder[shape]
  })

  return { restoredText, replaced, unknown: [...unknown] }
}
