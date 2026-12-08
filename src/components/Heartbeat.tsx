import { useEffect, useState } from 'react'
import { subheadingClass } from './styles'

const STALL_THRESHOLD_MS = 250

// Proves whether the main thread is alive. It is driven by
// requestAnimationFrame callbacks, which run ON the main thread, so while a
// long task blocks that thread the counter stops and a long gap is recorded.
//
// Do not replace this with a CSS animation: transform/opacity animations run
// on the compositor and keep moving while the main thread is frozen, which
// would hide exactly the freeze this page is meant to show.
export function Heartbeat() {
  const [frames, setFrames] = useState(0)
  const [lastStallMs, setLastStallMs] = useState<number | null>(null)

  useEffect(() => {
    let rafId = 0
    let previous = performance.now()

    const tick = (now: number) => {
      const gap = now - previous
      previous = now
      setFrames((count) => count + 1)
      if (gap > STALL_THRESHOLD_MS) setLastStallMs(Math.round(gap))
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)

    return () => cancelAnimationFrame(rafId)
  }, [])

  return (
    <section aria-labelledby="heartbeat-heading">
      <h3 id="heartbeat-heading" className={subheadingClass}>
        Main thread heartbeat
      </h3>
      <p className="mt-3 font-mono text-5xl tabular-nums">{frames}</p>
      <p className="mt-2 text-sm text-ink-soft">
        Frames painted by JavaScript. If this stops climbing, the page is frozen.
      </p>
      <p className="mt-1 font-mono text-sm">
        {lastStallMs === null ? (
          'Last freeze: none yet'
        ) : (
          <span className="text-signal-ink">Last freeze: {lastStallMs} ms</span>
        )}
      </p>
    </section>
  )
}
