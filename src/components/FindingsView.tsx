import { countByType } from '../model/countByType.ts'
import type { DetectResponse } from '../worker/protocol'
import { HighlightedText } from './HighlightedText'
import { CopyButton } from './CopyButton'
import { SpanList } from './SpanList'
import { StepHeading } from './StepHeading'
import { alertClass, textareaClass } from './styles'
import { SPAN_TYPE_STYLES } from './spanTypeStyles'

interface Props {
  text: string
  reply: DetectResponse
  redactedText: string
}

export function FindingsView({ text, reply, redactedText }: Props) {
  const { spans, timings, chunkCount, unreadableWords, unplacedWords } = reply
  const counts = countByType(spans)

  return (
    <div className="flex flex-col gap-5">
      <div role="status" className="flex flex-col gap-2">
        {spans.length === 0 ? (
          <p className="border-l-4 border-ok bg-ok/10 px-3 py-2">
            <strong>No personal data found.</strong> The model can miss things, so read the text before you share it.
          </p>
        ) : (
          <>
            <p className="text-lg font-semibold">
              Found {spans.length} {spans.length === 1 ? 'item' : 'items'}
            </p>
            <ul className="flex flex-wrap gap-2">
              {counts.map(({ type, count }) => (
                <li key={type} className={`${SPAN_TYPE_STYLES[type].colorClass} px-2 py-0.5 font-sans text-sm font-bold`}>
                  {SPAN_TYPE_STYLES[type].label} <span className="tabular-nums">{count}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="review-heading" className="flex min-w-0 flex-col gap-3">
          <StepHeading id="review-heading" step={3}>
            Review what was found
          </StepHeading>
          <HighlightedText text={text} spans={spans} />
        </section>
        <section aria-labelledby="copy-heading" className="flex min-w-0 flex-col gap-3">
          <StepHeading id="copy-heading" step={4}>
            Copy the redacted text
          </StepHeading>
          <label htmlFor="redacted-text" className="sr-only">
            Redacted text
          </label>
          {/* A read-only textarea, not a paragraph: the text is a plain string (never HTML), and a keyboard user
              can select it when the Copy button cannot work. field-sizing grows it to fit (browsers without it
              keep the 4 rows and scroll). */}
          <textarea
            id="redacted-text"
            readOnly
            value={redactedText}
            rows={4}
            className={`${textareaClass} field-sizing-content max-h-112 shadow-[4px_4px_0_0_var(--color-ink)]`}
          />
          <CopyButton text={redactedText} label="Copy redacted text" />
        </section>
      </div>

      {unreadableWords > 0 && (
        <p className={`${alertClass} text-sm`}>
          The model could not read {unreadableWords} {unreadableWords === 1 ? 'word' : 'words'} (its vocabulary has no
          entry, for example an emoji or full-width letters), so a name inside would be missed. The regex detectors
          still ran on them.
        </p>
      )}
      {unplacedWords > 0 && (
        <p className={`${alertClass} text-sm`}>
          {unplacedWords} {unplacedWords === 1 ? 'word' : 'words'} from the model could not be matched to the text and{' '}
          {unplacedWords === 1 ? 'was' : 'were'} skipped.
        </p>
      )}

      <details className="border-t border-rule pt-3">
        <summary className="cursor-pointer font-semibold">Findings table</summary>
        <div className="mt-3 flex flex-col gap-3">
          <p className="font-mono text-xs text-ink-soft">
            {chunkCount} {chunkCount === 1 ? 'chunk' : 'chunks'} · model {timings.nerMs.toFixed(0)} ms · regex{' '}
            {timings.regexMs.toFixed(0)} ms · total {timings.totalMs.toFixed(0)} ms
          </p>
          <SpanList text={text} spans={spans} />
          <p className="text-xs text-ink-soft">
            Spans labelled MISC (nationalities, events and the like) are detected but left out; change
            REPORT_MISC_SPANS in src/pipeline/config.ts to include them.
          </p>
        </div>
      </details>
    </div>
  )
}
