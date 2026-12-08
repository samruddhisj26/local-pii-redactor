import { useState } from 'react'
import { buttonClass } from './styles'

type CopyState = 'idle' | 'copied' | 'unavailable'

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<CopyState>('idle')

  const copy = async () => {
    try {
      // navigator.clipboard is missing outside secure contexts, and
      // writeText rejects when permission is denied.
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('unavailable')
    }
  }

  return (
    <span className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={copy} className={buttonClass}>
        {label}
      </button>
      <span role="status" className="text-sm text-ink-soft">
        {state === 'copied' && 'Copied.'}
        {state === 'unavailable' &&
          'Copying is not available here. Select the text in the box and copy it yourself (Ctrl or Cmd + C).'}
      </span>
    </span>
  )
}
