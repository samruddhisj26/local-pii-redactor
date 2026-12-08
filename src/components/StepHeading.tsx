import type { ReactNode } from 'react'

interface Props {
  id: string
  /** Shown in the ink square; omit for a section that is not a step. */
  step?: number
  children: ReactNode
}

// The ink square echoes the redaction bar in the page title.
export function StepHeading({ id, step, children }: Props) {
  return (
    <h2 id={id} className="flex items-center gap-3 text-xl font-bold leading-tight">
      {step !== undefined && (
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center bg-ink font-mono text-sm text-paper">
          {step}
        </span>
      )}
      {children}
    </h2>
  )
}
