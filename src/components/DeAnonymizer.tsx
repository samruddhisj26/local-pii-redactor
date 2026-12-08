import { useState } from 'react'
import { restore } from '../redaction/restore.ts'
import type { Session } from '../redaction/session.ts'
import { CopyButton } from './CopyButton'
import { StepHeading } from './StepHeading'
import { alertClass, textareaClass } from './styles'

export function DeAnonymizer({ session }: { session: Session }) {
  const [pasted, setPasted] = useState('')
  const { restoredText, replaced, unknown } = restore(pasted, session)
  const hasMapping = Object.keys(session.originalByPlaceholder).length > 0

  return (
    <section aria-labelledby="deanon-heading" className="flex flex-col gap-4">
      <StepHeading id="deanon-heading">Put the originals back</StepHeading>
      <p className="max-w-prose text-ink-soft">
        Paste text that still has placeholders in it, for example an AI tool's reply to your redacted text. Each
        placeholder this session issued is swapped for the original. Different spellings of one name share a
        placeholder and come back as the first spelling seen. Text you wrote yourself that looks like a placeholder
        this session issued cannot be told apart from it, so it is restored too.
      </p>
      {!hasMapping && (
        <p className={alertClass}>
          <strong>Nothing to restore yet.</strong> This session has no mapping. Redact some text first, in the Redact
          tab, and its placeholders will work here.
        </p>
      )}

      <label htmlFor="pasted-text" className="font-semibold">
        Text with placeholders
      </label>
      <textarea
        id="pasted-text"
        value={pasted}
        onChange={(event) => setPasted(event.target.value)}
        rows={6}
        placeholder="Dear [PERSON_1], thank you for your message…"
        className={textareaClass}
      />

      <label htmlFor="restored-text" className="font-semibold">
        Restored text
      </label>
      <textarea id="restored-text" readOnly value={restoredText} rows={6} className={textareaClass} />
      <CopyButton text={restoredText} label="Copy restored text" />

      <div role="status" className="flex flex-col gap-2">
        {pasted !== '' && (
          <p>
            <strong className="tabular-nums">{replaced}</strong> {replaced === 1 ? 'placeholder' : 'placeholders'} replaced.
          </p>
        )}
        {unknown.length > 0 && (
          <div className={alertClass}>
            <p>Not in this session, left as they are:</p>
            <ul className="mt-1 flex flex-wrap gap-2 font-mono text-sm">
              {unknown.map((shape) => (
                <li key={shape} className="border border-ink bg-paper px-1.5">
                  {shape}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
