import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  PanelRightClose,
  Plus,
  Search,
} from 'lucide-react'
import { api } from '../../lib/api'
import type { EditorState, Job, TenderExtraction } from '../../types'
import { Stats } from '../Stats'
import { EditorItemCard } from './EditorItemCard'
import { ItemForm } from './ItemForm'

type Scope = 'catalog' | 'all'
type Focus = 'none' | 'not_reviewed' | 'edited' | 'excluded'

interface Props {
  job: Job
  /** Asks the page to widen (and hide the sidebar) while the PDF is open. */
  onWideChange: (wide: boolean) => void
}

function Progress({ label, done, total }: { label: string; done: number; total: number }) {
  const percent = total ? Math.round((100 * done) / total) : 0
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-ink-700">{label}</span>
        <span className="tabular-nums text-ink-500">
          {done} of {total} reviewed
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-100">
        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

export function EditorView({ job, onWideChange }: Props) {
  const [state, setState] = useState<EditorState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [scope, setScope] = useState<Scope>('catalog')
  const [focus, setFocus] = useState<Focus>('none')
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [pdfOpen, setPdfOpen] = useState(false)

  useEffect(() => {
    setState(null)
    setError(null)
    api
      .editor(job.id)
      .then((loaded) => {
        setState(loaded)
        // Tenders where nothing is in the catalog start on all lines.
        if (loaded.summary.in_catalog === 0) setScope('all')
      })
      .catch((cause: Error) => setError(cause.message))
  }, [job.id])

  useEffect(() => {
    onWideChange(pdfOpen)
  }, [pdfOpen, onWideChange])

  useEffect(() => () => onWideChange(false), [onWideChange])

  const visible = useMemo(() => {
    if (!state) return []
    const needle = query.trim().toLowerCase()

    return state.items.filter((item) => {
      if (focus === 'excluded') {
        if (!item.excluded) return false
      } else {
        if (scope === 'catalog' && !item.in_catalog) return false
        if (focus === 'not_reviewed' && (item.reviewed || item.excluded)) return false
        if (focus === 'edited' && !(item.edited || item.added)) return false
      }
      return (
        !needle ||
        `${item.index + 1} ${item.product_name} ${item.product_type ?? ''}`.toLowerCase().includes(needle)
      )
    })
  }, [state, scope, focus, query])

  // Stats describe the corrected tender, without excluded lines.
  const corrected = useMemo<TenderExtraction | null>(() => {
    if (!state || !job.result) return null
    return {
      tender: job.result.tender,
      products: state.items
        .filter((item) => !item.excluded)
        .map((item) => ({
          product_name: item.product_name,
          quantity: item.quantity,
          technical_requirements: item.requirements.map((entry) => entry.requirement),
        })),
    }
  }, [state, job.result])

  async function update(action: () => Promise<EditorState>) {
    setState(await action())
  }

  function openPdf() {
    if (window.matchMedia('(min-width: 1024px)').matches) setPdfOpen(true)
    else window.open(api.pdfUrl(job.id), '_blank', 'noopener')
  }

  function download() {
    if (!corrected) return
    const blob = new Blob([JSON.stringify(corrected, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${job.id}-requirements.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  if (error) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <p>Could not load the requirements: {error}</p>
      </div>
    )
  }

  if (!state || !corrected) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-ink-200/80 bg-white py-16 text-sm text-ink-500">
        <Loader2 className="size-4 animate-spin" />
        Loading the requirements…
      </div>
    )
  }

  const { summary } = state
  const catalogCount = state.items.filter((item) => item.in_catalog && !item.excluded).length

  const editor = (
    <div className="animate-rise min-w-0 space-y-5">
      {!pdfOpen && <Stats extraction={corrected} />}

      <section className="space-y-4 rounded-2xl border border-ink-200/80 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold text-ink-900">Review the extracted requirements</h3>
            <p className="mt-0.5 text-sm text-ink-500">
              Check each line against the tender and correct what the AI got wrong. Start with the
              lines you have a product for.
            </p>
          </div>
          {state.pdf_available && !pdfOpen && (
            <button
              type="button"
              onClick={openPdf}
              className="inline-flex items-center gap-2 rounded-lg border border-ink-200 px-3 py-2 text-sm font-medium text-ink-700 transition hover:bg-ink-50"
            >
              <FileText className="size-4" />
              Show tender PDF
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Progress label="Lines you have a product for" done={summary.in_catalog_reviewed} total={summary.in_catalog} />
          <Progress label="All lines" done={summary.reviewed} total={summary.total} />
        </div>

        {(summary.edited || summary.added || summary.excluded || summary.requirement_changes) > 0 && (
          <p className="text-xs text-ink-500">
            Your corrections: {summary.edited} line{summary.edited === 1 ? '' : 's'} edited ·{' '}
            {summary.requirement_changes} requirement change{summary.requirement_changes === 1 ? '' : 's'} ·{' '}
            {summary.added} added · {summary.excluded} excluded. The extraction itself is kept, so every
            change can be undone.
          </p>
        )}

        {!state.editable && (
          <p className="rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-500">
            The sample tender is read-only. Upload a tender to review and correct it.
          </p>
        )}
      </section>

      <div className="sticky top-[65px] z-20 space-y-2 rounded-xl border border-ink-200/80 bg-white/90 p-2.5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-ink-100 p-0.5 text-sm font-medium">
            {([
              ['catalog', `Your catalog lines · ${catalogCount}`],
              ['all', `All lines · ${summary.total}`],
            ] as const).map(([value, text]) => (
              <button
                key={value}
                type="button"
                onClick={() => setScope(value)}
                className={`rounded-md px-3 py-1.5 transition ${
                  scope === value && focus !== 'excluded' ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800'
                }`}
              >
                {text}
              </button>
            ))}
          </div>

          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by line number or name…"
              className="w-full rounded-lg border border-ink-200 bg-ink-50/60 py-2 pl-9 pr-3 text-sm text-ink-900 outline-none transition placeholder:text-ink-400 focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-100"
            />
          </div>

          <button
            type="button"
            onClick={download}
            title="Download the corrected requirements as JSON"
            className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm font-medium text-ink-700 transition hover:bg-ink-50"
          >
            <Download className="size-4" />
            JSON
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {([
            ['none', 'Everything'],
            ['not_reviewed', 'Not reviewed yet'],
            ['edited', 'Changed by you'],
            ['excluded', `Excluded · ${summary.excluded}`],
          ] as const).map(([value, text]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFocus(value)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                focus === value ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-100'
              }`}
            >
              {text}
            </button>
          ))}
        </div>
      </div>

      {state.editable &&
        (adding ? (
          <div className="overflow-hidden rounded-2xl border border-brand-200 bg-white">
            <p className="border-b border-ink-100 px-5 py-3 font-semibold text-ink-900">Add a missing tender line</p>
            <ItemForm
              initial={{ product_name: '', product_type: null, quantity: null, requirements: [] }}
              productTypes={state.product_types}
              parameters={state.parameters}
              submitLabel="Add line"
              onSubmit={async (input) => {
                await update(() => api.addItem(job.id, input))
                setAdding(false)
                setScope('all')
                setFocus('edited')
              }}
              onCancel={() => setAdding(false)}
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-ink-300 bg-white/60 py-3 text-sm font-medium text-ink-600 transition hover:border-brand-400 hover:text-brand-700"
          >
            <Plus className="size-4" />
            Add a line the AI missed
          </button>
        ))}

      <div className="space-y-2.5">
        {visible.map((item) => (
          <EditorItemCard
            key={item.index}
            item={item}
            editable={state.editable}
            productTypes={state.product_types}
            parameters={state.parameters}
            onSave={(input) => update(() => api.saveItem(job.id, item.index, input))}
            onUndoAll={() => update(() => api.undoItem(job.id, item.index))}
            onExclude={(value) => update(() => api.setExcluded(job.id, item.index, value))}
            onReview={(value) => update(() => api.setReviewed(job.id, item.index, value))}
          />
        ))}

        {visible.length === 0 && (
          <p className="rounded-2xl border border-dashed border-ink-200 bg-white px-6 py-10 text-center text-sm text-ink-500">
            {focus === 'not_reviewed'
              ? 'Everything here is reviewed. 🎉'
              : 'No line matches the current filters.'}
          </p>
        )}
      </div>
    </div>
  )

  if (!pdfOpen) return editor

  return (
    <div className="grid grid-cols-2 gap-5">
      {editor}
      <aside className="sticky top-[81px] flex h-[calc(100vh-97px)] flex-col overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
        <div className="flex items-center gap-2 border-b border-ink-100 px-4 py-2.5 text-sm">
          <FileText className="size-4 text-brand-600" />
          <span className="flex-1 truncate font-medium text-ink-800">{job.filename}</span>
          <a
            href={api.pdfUrl(job.id)}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-ink-600 hover:bg-ink-100"
          >
            <ExternalLink className="size-3.5" />
            New tab
          </a>
          <button
            type="button"
            onClick={() => setPdfOpen(false)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-ink-600 hover:bg-ink-100"
          >
            <PanelRightClose className="size-3.5" />
            Close
          </button>
        </div>
        <iframe src={api.pdfUrl(job.id)} title="Tender PDF" className="flex-1" />
      </aside>
    </div>
  )
}
