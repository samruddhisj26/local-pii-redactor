import { useRef, useState } from 'react'
import { SAMPLE_TEXT } from '../model/sampleText.ts'
import type { DetectResponse } from '../worker/protocol'
import type { Span } from '../pipeline/span.ts'
import type { Redaction } from '../redaction/redact.ts'
import { FindingsView } from './FindingsView'
import { StepHeading } from './StepHeading'
import { alertClass, primaryButtonClass, quietButtonClass, textareaClass } from './styles'

// `text` is the text that was analysed, kept with the reply: the spans are
// offsets into it, so they must not be applied to a text box that was edited since.
type Outcome =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'done'; text: string; reply: DetectResponse; redaction: Redaction }
  | { kind: 'error'; message: string }

interface Props {
  text: string
  onTextChange: (text: string) => void
  isModelLoaded: boolean
  detect: (text: string) => Promise<DetectResponse>
  redactText: (text: string, spans: readonly Span[]) => Redaction
}

export function PiiFinder({ text, onTextChange, isModelLoaded, detect, redactText }: Props) {
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' })

  // Each run takes a ticket. A reply is shown only if its ticket is still the
  // newest, so a slow older reply cannot overwrite a newer result.
  const latestTicket = useRef(0)

  const run = async () => {
    const ticket = ++latestTicket.current
    const analysed = text
    setOutcome({ kind: 'running' })
    try {
      const reply = await detect(analysed)
      if (ticket === latestTicket.current) {
        // Only the newest run touches the session, so a stale reply cannot add to the mapping.
        setOutcome({ kind: 'done', text: analysed, reply, redaction: redactText(analysed, reply.spans) })
      }
    } catch (error) {
      if (ticket === latestTicket.current) {
        setOutcome({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
      }
    }
  }

  const hasText = text.trim() !== ''
  const canRun = isModelLoaded && hasText && outcome.kind !== 'running'

  return (
    <section aria-labelledby="paste-heading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <StepHeading id="paste-heading" step={2}>
          Paste your text
        </StepHeading>
        <label htmlFor="input-text" className="sr-only">
          Text to redact
        </label>
        <textarea
          id="input-text"
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          rows={7}
          className={textareaClass}
        />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <button type="button" onClick={run} disabled={!canRun} className={primaryButtonClass}>
            Find PII
          </button>
          <button type="button" onClick={() => onTextChange('')} disabled={!hasText} className={quietButtonClass}>
            Clear text
          </button>
          <button type="button" onClick={() => onTextChange(SAMPLE_TEXT)} className={quietButtonClass}>
            Use the sample text
          </button>
        </div>
        {!isModelLoaded && <p className="text-sm text-ink-soft">Load the model in step 1 first.</p>}
      </div>

      <Results outcome={outcome} />
    </section>
  )
}

function Results({ outcome }: { outcome: Outcome }) {
  switch (outcome.kind) {
    case 'idle':
      return (
        <div className="border-2 border-dashed border-ink-soft p-5 text-ink-soft">
          <p className="font-semibold text-ink">Nothing found yet.</p>
          <p className="mt-1 max-w-prose">
            After you press Find PII, this area shows your text with every finding marked so you can check it, and
            the redacted version to copy.
          </p>
        </div>
      )
    case 'running':
      return (
        <div role="status" className="flex flex-col gap-3">
          <p className="font-semibold">Reading your text…</p>
          {/* Redaction bars that pulse; the pulse stops under prefers-reduced-motion. */}
          <div aria-hidden="true" className="flex flex-col gap-2">
            <div className="h-5 w-11/12 bg-ink/15 motion-safe:animate-pulse" />
            <div className="h-5 w-3/4 bg-ink/15 motion-safe:animate-pulse" />
            <div className="h-5 w-5/6 bg-ink/15 motion-safe:animate-pulse" />
          </div>
        </div>
      )
    case 'error':
      return (
        <p role="alert" className={alertClass}>
          <strong>Something went wrong:</strong> {outcome.message}
        </p>
      )
    case 'done':
      return <FindingsView text={outcome.text} reply={outcome.reply} redactedText={outcome.redaction.redactedText} />
  }
}
