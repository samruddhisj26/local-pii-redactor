import { useRef, type KeyboardEvent } from 'react'
import { focusRingClass } from './styles'

export type Mode = 'redact' | 'deanonymize'

const TABS: { mode: Mode; label: string }[] = [
  { mode: 'redact', label: 'Redact' },
  { mode: 'deanonymize', label: 'De-anonymize' },
]

export const tabId = (mode: Mode) => `tab-${mode}`
export const panelId = (mode: Mode) => `panel-${mode}`

interface Props {
  mode: Mode
  onChange: (mode: Mode) => void
}

// Tabs pattern: one tab is in the tab order, the arrow keys move between them.
export function ModeTabs({ mode, onChange }: Props) {
  const buttons = useRef<Record<Mode, HTMLButtonElement | null>>({ redact: null, deanonymize: null })

  const select = (next: Mode) => {
    onChange(next)
    buttons.current[next]?.focus()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const index = TABS.findIndex((tab) => tab.mode === mode)
    if (event.key === 'ArrowRight') select(TABS[(index + 1) % TABS.length].mode)
    else if (event.key === 'ArrowLeft') select(TABS[(index + TABS.length - 1) % TABS.length].mode)
    else if (event.key === 'Home') select(TABS[0].mode)
    else if (event.key === 'End') select(TABS[TABS.length - 1].mode)
    else return
    event.preventDefault()
  }

  return (
    <div role="tablist" aria-label="Mode" className="flex border-b-2 border-ink" onKeyDown={onKeyDown}>
      {TABS.map((tab) => {
        const isSelected = tab.mode === mode
        return (
          <button
            key={tab.mode}
            ref={(element) => {
              buttons.current[tab.mode] = element
            }}
            type="button"
            role="tab"
            id={tabId(tab.mode)}
            aria-selected={isSelected}
            aria-controls={panelId(tab.mode)}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(tab.mode)}
            className={`px-5 py-2.5 text-lg font-semibold focus-visible:outline-offset-[-3px] ${focusRingClass} ${
              isSelected ? 'bg-ink text-paper' : 'text-ink hover:bg-rule'
            }`}
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}
