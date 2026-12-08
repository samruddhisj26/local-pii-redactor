import { useState } from 'react'
import type { OfflineCopyStatus } from '../hooks/useOfflineCopy'
import type { Aggregation, NerResponse } from '../worker/protocol'
import { Heartbeat } from './Heartbeat'
import { RawTokensPanel } from './RawTokensPanel'
import { RuntimeInfo } from './RuntimeInfo'
import { subheadingClass } from './styles'

interface Props {
  text: string
  isModelLoaded: boolean
  libraryVersion: string | null
  offlineCopy: OfflineCopyStatus
  findEntities: (text: string, aggregation: Aggregation) => Promise<NerResponse>
}

// The learning aids: what the page is made of and what the model sees. Closed
// by default so the main flow stays clear.
export function UnderTheHood({ text, isModelLoaded, libraryVersion, offlineCopy, findEntities }: Props) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <details
      open={isOpen}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
      className="border-t-2 border-ink pt-4"
    >
      <summary className="cursor-pointer text-lg font-bold">Under the hood</summary>
      <div className="mt-5 flex flex-col gap-8">
        <section aria-labelledby="runtime-heading" className="flex flex-col gap-2">
          <h3 id="runtime-heading" className={subheadingClass}>
            Runtime
          </h3>
          <RuntimeInfo libraryVersion={libraryVersion} offlineCopy={offlineCopy} />
        </section>

        {/* Mounted only while open: it repaints every frame, which is wasted work when nobody can see it. */}
        {isOpen && <Heartbeat />}

        <section aria-labelledby="tokens-heading" className="flex flex-col gap-3">
          <h3 id="tokens-heading" className={subheadingClass}>
            Raw model tokens
          </h3>
          <p className="max-w-prose text-sm text-ink-soft">
            What the model says for the text in step 2, token by token, before any of this app's alignment, merging or
            regex rules.
          </p>
          <RawTokensPanel text={text} isModelLoaded={isModelLoaded} findEntities={findEntities} />
        </section>
      </div>
    </details>
  )
}
