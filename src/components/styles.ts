// Class strings shared by several components. Written out in full so Tailwind
// can see them when it scans the source.

const focusRing = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-signal'

export const buttonClass = `border-2 border-ink px-4 py-2 font-semibold transition-colors ${focusRing} disabled:cursor-not-allowed disabled:opacity-40`

export const primaryButtonClass = `${buttonClass} bg-ink text-paper enabled:hover:bg-signal-ink`

// A button that reads as a link, for small actions next to a field.
export const quietButtonClass = `text-sm font-semibold underline underline-offset-4 enabled:hover:text-signal-ink ${focusRing} disabled:cursor-not-allowed disabled:opacity-40`

export const textareaClass = `border-2 border-ink bg-sheet p-3 font-mono text-sm leading-7 ${focusRing}`

export const subheadingClass = 'text-sm font-bold uppercase tracking-widest text-ink-soft'

export const alertClass = 'border-l-4 border-signal bg-signal/10 px-3 py-2'

export const cardClass = 'border-2 border-ink bg-sheet p-4 sm:p-5'

export const tableClass = 'w-full border-collapse text-left font-mono text-sm'

export const focusRingClass = focusRing
