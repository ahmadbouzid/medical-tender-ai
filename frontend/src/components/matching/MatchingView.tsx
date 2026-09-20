import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Loader2, Search } from 'lucide-react'
import { api } from '../../lib/api'
import type { Job, MatchingReport, MatchStatus, ProductSummary } from '../../types'
import { STATUS_ORDER } from '../../lib/matching'
import { CoverageOverview } from './CoverageOverview'
import { MatchRow } from './MatchRow'
import { RulesPanel } from './RulesPanel'

export function MatchingView({ job }: { job: Job }) {
  const [report, setReport] = useState<MatchingReport | null>(null)
  const [products, setProducts] = useState<ProductSummary[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busyIndex, setBusyIndex] = useState<number | null>(null)
  const [filter, setFilter] = useState<MatchStatus | null>(null)
  const [query, setQuery] = useState('')

  const editable = job.id !== 'sample'

  useEffect(() => {
    setReport(null)
    setError(null)
    Promise.all([api.matching(job.id), api.products()])
      .then(([matching, catalog]) => {
        setReport(matching)
        setProducts(catalog)
      })
      .catch((cause: Error) => setError(cause.message))
  }, [job.id])

  async function update(index: number, action: () => Promise<MatchingReport>) {
    setBusyIndex(index)
    setError(null)
    try {
      setReport(await action())
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setBusyIndex(null)
    }
  }

  // Problems first, so the owner's attention goes where decisions are needed.
  const visible = useMemo(() => {
    if (!report) return []
    const needle = query.trim().toLowerCase()

    return report.items
      .filter((item) => !filter || item.status === filter)
      .filter(
        (item) =>
          !needle ||
          `${item.product_name} ${item.product?.designation ?? ''} ${item.product?.brand ?? ''}`
            .toLowerCase()
            .includes(needle),
      )
      .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status))
  }, [report, filter, query])

  if (error && !report) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <p>Could not match this tender against your catalog: {error}</p>
      </div>
    )
  }

  if (!report) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-ink-200/80 bg-white py-16 text-sm text-ink-500">
        <Loader2 className="size-4 animate-spin" />
        Comparing the tender with your catalog…
      </div>
    )
  }

  return (
    <div className="animate-rise space-y-5">
      <CoverageOverview summary={report.summary} filter={filter} onFilter={setFilter} />

      <RulesPanel />

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search requested items or your products…"
          className="w-full rounded-xl border border-ink-200 bg-white py-2.5 pl-9 pr-3 text-sm text-ink-900 outline-none transition placeholder:text-ink-400 focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
        />
      </div>

      <div className="space-y-3">
        {visible.map((item) => (
          <MatchRow
            key={item.index}
            item={item}
            products={products}
            editable={editable}
            busy={busyIndex === item.index}
            onChoose={(key) => update(item.index, () => api.chooseProduct(job.id, item.index, key))}
            onReset={() => update(item.index, () => api.resetMatch(job.id, item.index))}
            onConfirm={() => update(item.index, () => api.confirmMatch(job.id, item.index))}
            onUnconfirm={() => update(item.index, () => api.unconfirmMatch(job.id, item.index))}
            onSaveSpecification={async (specification) => {
              // Errors surface in the form itself, so they are not caught here.
              await api.saveSpecification(item.product!.key, specification)
              setReport(await api.matching(job.id))
            }}
          />
        ))}

        {visible.length === 0 && (
          <p className="rounded-2xl border border-dashed border-ink-200 bg-white px-6 py-10 text-center text-sm text-ink-500">
            No item matches the current filters.
          </p>
        )}
      </div>
    </div>
  )
}
