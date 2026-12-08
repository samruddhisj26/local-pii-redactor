import { useState } from 'react'
import { AppHeader } from './components/AppHeader'
import { DeAnonymizer } from './components/DeAnonymizer'
import { ModelLoader, type ModelState } from './components/ModelLoader'
import { ModeTabs, panelId, tabId, type Mode } from './components/ModeTabs'
import { PiiFinder } from './components/PiiFinder'
import { SessionPanel } from './components/SessionPanel'
import { UnderTheHood } from './components/UnderTheHood'
import { useOfflineCopy } from './hooks/useOfflineCopy'
import { useRedactionSession } from './hooks/useRedactionSession'
import { useRedactorWorker } from './hooks/useRedactorWorker'
import { SAMPLE_TEXT } from './model/sampleText.ts'

export default function App() {
  const { status, loadProgress, loadModel, findEntities, detect } = useRedactorWorker()
  const { session, redactText, clearSession } = useRedactionSession()
  const offlineCopy = useOfflineCopy()
  const [mode, setMode] = useState<Mode>('redact')
  const [model, setModel] = useState<ModelState>({ kind: 'idle' })
  const [libraryVersion, setLibraryVersion] = useState<string | null>(null)
  // Lives here because two places read it: the Redact tab and the raw tokens view.
  const [text, setText] = useState(SAMPLE_TEXT)

  const handleLoad = async () => {
    setModel({ kind: 'loading' })
    try {
      const reply = await loadModel()
      setLibraryVersion(reply.libraryVersion)
      setModel({ kind: 'loaded', loadMs: reply.loadMs })
    } catch (error) {
      setModel({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
    }
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:bg-ink focus:px-3 focus:py-2 focus:text-paper focus-visible:outline-3 focus-visible:outline-signal"
      >
        Skip to the tool
      </a>
      <AppHeader />
      <main id="main" tabIndex={-1} className="flex flex-col gap-8">
        <ModelLoader workerStatus={status} model={model} progress={loadProgress} onLoad={handleLoad} />
        <div className="flex flex-col gap-6">
          <ModeTabs mode={mode} onChange={setMode} />
          {/* Both panels stay mounted (hidden, not removed) so switching tabs keeps what you typed and found. */}
          <div role="tabpanel" id={panelId('redact')} aria-labelledby={tabId('redact')} hidden={mode !== 'redact'}>
            <PiiFinder
              text={text}
              onTextChange={setText}
              isModelLoaded={model.kind === 'loaded'}
              detect={detect}
              redactText={redactText}
            />
          </div>
          <div
            role="tabpanel"
            id={panelId('deanonymize')}
            aria-labelledby={tabId('deanonymize')}
            hidden={mode !== 'deanonymize'}
          >
            <DeAnonymizer session={session} />
          </div>
        </div>
        <SessionPanel session={session} onClear={clearSession} />
        <UnderTheHood
          text={text}
          isModelLoaded={model.kind === 'loaded'}
          libraryVersion={libraryVersion}
          offlineCopy={offlineCopy}
          findEntities={findEntities}
        />
      </main>
      <footer className="border-t border-rule pt-4 text-sm text-ink-soft">
        Model: Xenova/bert-base-NER, an ONNX conversion of dslim/bert-base-NER (both MIT licence), run with
        Transformers.js. Nothing you paste here is stored or sent anywhere.
      </footer>
    </div>
  )
}
