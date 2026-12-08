import { useCallback, useRef, useState } from 'react'
import type { Span } from '../pipeline/span.ts'
import { redact, type Redaction } from '../redaction/redact.ts'
import { emptySession, type Session } from '../redaction/session.ts'

// The mapping lives here, in React state, and nowhere else: never in
// localStorage, sessionStorage, IndexedDB, cookies or the URL, and it is never
// sent anywhere. Reloading the page forgets it.
export function useRedactionSession() {
  const [session, setSession] = useState<Session>(emptySession)
  // The newest session, readable inside an async handler. A reply that arrives
  // after "Clear session" must start from the cleared session, not from the
  // one the click handler saw when the run began.
  const latest = useRef(session)

  const commit = useCallback((next: Session) => {
    latest.current = next
    setSession(next)
  }, [])

  const redactText = useCallback(
    (text: string, spans: readonly Span[]): Redaction => {
      const redaction = redact(text, spans, latest.current)
      commit(redaction.session)
      return redaction
    },
    [commit],
  )

  const clearSession = useCallback(() => commit(emptySession()), [commit])

  return { session, redactText, clearSession }
}
