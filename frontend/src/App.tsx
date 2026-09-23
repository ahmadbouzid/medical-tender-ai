import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { api } from './lib/api'
import type { Health, Job, JobSummary } from './types'
import { EmptyState } from './components/EmptyState'
import { JobWorkspace } from './components/JobWorkspace'
import { Header } from './components/Header'
import { HistoryList } from './components/HistoryList'
import { ProcessingState } from './components/ProcessingState'
import { UploadPanel } from './components/UploadPanel'

const READ_FAILED =
  'This tender could not be read. Check that the PDF opens correctly on your computer, then upload it again.'

export default function App() {
  const [health, setHealth] = useState<Health | null>(null)
  const [jobs, setJobs] = useState<JobSummary[]>([])
  const [active, setActive] = useState<Job | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The requirements editor widens the page while the tender PDF is open.
  const [wide, setWide] = useState(false)

  const pollRef = useRef<number | null>(null)

  const refreshList = useCallback(() => {
    api.list().then(setJobs).catch(() => undefined)
  }, [])

  useEffect(() => {
    api
      .health()
      .then(setHealth)
      .catch(() =>
        setError(
          'The app is not responding. Make sure it is running, then reload this page.',
        ),
      )
    refreshList()

    // ?sample opens straight on the stored extraction — a safe entry point
    // for a live demo that does not depend on the API key or the network.
    if (new URLSearchParams(window.location.search).has('sample')) {
      api.sample().then(setActive).catch(() => undefined)
    }
  }, [refreshList])

  const stopPolling = useCallback(() => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [])

  useEffect(() => stopPolling, [stopPolling])

  const poll = useCallback(
    (id: string) => {
      stopPolling()

      pollRef.current = window.setInterval(async () => {
        try {
          const job = await api.get(id)

          if (job.status === 'succeeded' || job.status === 'failed') {
            stopPolling()
            setBusy(false)
            setActive(job)
            refreshList()

            if (job.status === 'failed') {
              // The technical cause stays in the tender file for troubleshooting.
              setError(READ_FAILED)
            }
          }
        } catch (cause) {
          stopPolling()
          setBusy(false)
          setError((cause as Error).message)
        }
      }, 2000)
    },
    [refreshList, stopPolling],
  )

  async function handleUpload(file: File) {
    setError(null)
    setBusy(true)
    setActive(null)

    try {
      const summary = await api.upload(file)
      setActive({ ...summary, result: null } as Job)
      refreshList()
      poll(summary.id)
    } catch (cause) {
      setBusy(false)
      setError((cause as Error).message)
    }
  }

  async function loadSample() {
    setError(null)
    try {
      setActive(await api.sample())
    } catch (cause) {
      setError((cause as Error).message)
    }
  }

  async function select(id: string) {
    setError(null)
    try {
      const job = await api.get(id)
      setActive(job)

      if (job.status === 'pending' || job.status === 'running') {
        setBusy(true)
        poll(id)
      }

      if (job.status === 'failed') setError(READ_FAILED)
    } catch (cause) {
      setError((cause as Error).message)
    }
  }

  const hasResult = active?.status === 'succeeded' && active.result !== null
  const processing = busy || active?.status === 'running'

  return (
    <div className="app-backdrop min-h-screen">
      <div className="print:hidden">
        <Header health={health} />
      </div>

      <main className={`mx-auto px-6 py-8 print:max-w-none print:p-0 ${wide ? 'max-w-none' : 'max-w-7xl'}`}>
        {error && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 print:hidden bg-red-50 px-4 py-3 text-sm text-red-800">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p className="flex-1">{error}</p>
            <button
              type="button"
              onClick={() => setError(null)}
              className="rounded p-0.5 transition hover:bg-red-100"
              aria-label="Dismiss"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {hasResult || processing ? (
          <div className={`grid gap-6 print:block ${wide ? '' : 'lg:grid-cols-[280px_1fr]'}`}>
            <aside
              className={`space-y-5 print:hidden lg:sticky lg:top-[81px] lg:self-start ${wide ? 'hidden' : ''}`}
            >
              <UploadPanel
                compact
                onUpload={handleUpload}
                onSample={loadSample}
                busy={Boolean(processing)}
                disabled={health ? !health.gemini_configured : false}
              />
              <HistoryList
                jobs={jobs}
                activeId={active?.id ?? null}
                onSelect={select}
              />
            </aside>

            <div className="min-w-0">
              {processing && active ? (
                <ProcessingState filename={active.filename} />
              ) : (
                hasResult && <JobWorkspace key={active.id} job={active} onWideChange={setWide} />
              )}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="text-center">
              <h2 className="text-2xl font-semibold tracking-tight text-ink-900">
                Is this tender worth bidding on?
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-ink-500">
                Upload a medical tender: every item and its requirements are read
                for you, compared with your products, and summed up in a clear
                recommendation.
              </p>
            </div>

            <UploadPanel
              onUpload={handleUpload}
              onSample={loadSample}
              busy={busy}
              disabled={health ? !health.gemini_configured : false}
            />

            <EmptyState />

            <HistoryList
              jobs={jobs}
              activeId={active?.id ?? null}
              onSelect={select}
            />
          </div>
        )}
      </main>

      <footer className="mx-auto max-w-7xl px-6 pb-10 pt-4 text-center text-xs text-ink-400 print:hidden">
        Medical Tender AI · read a tender, match your products, decide whether to bid
      </footer>
    </div>
  )
}
