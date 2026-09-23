import { CheckCircle2, Clock, FileWarning, Loader2 } from 'lucide-react'
import type { JobSummary } from '../types'
import { formatTime } from '../lib/format'

interface Props {
  jobs: JobSummary[]
  activeId: string | null
  onSelect: (id: string) => void
}

const STATUS_ICON = {
  pending: Clock,
  running: Loader2,
  succeeded: CheckCircle2,
  failed: FileWarning,
}

const STATUS_COLOR = {
  pending: 'text-ink-400',
  running: 'text-brand-600 animate-spin',
  succeeded: 'text-emerald-600',
  failed: 'text-red-500',
}

export function HistoryList({ jobs, activeId, onSelect }: Props) {
  if (jobs.length === 0) return null

  return (
    <section>
      <h2 className="mb-2.5 px-1 text-xs font-semibold uppercase tracking-wide text-ink-500">
        Your tenders
      </h2>

      <ul className="space-y-1.5">
        {jobs.map((job) => {
          const Icon = STATUS_ICON[job.status]

          return (
            <li key={job.id}>
              <button
                type="button"
                onClick={() => onSelect(job.id)}
                className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                  activeId === job.id
                    ? 'border-brand-300 bg-brand-50/70 ring-1 ring-brand-200'
                    : 'border-ink-200/80 bg-white hover:border-ink-300 hover:bg-ink-50/60'
                }`}
              >
                <Icon className={`size-4 shrink-0 ${STATUS_COLOR[job.status]}`} />

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink-900">
                    {job.filename}
                  </span>
                  <span className="block text-[11px] text-ink-500">
                    {formatTime(job.created_at)}
                    {job.status === 'succeeded' &&
                      ` · ${job.product_count} items`}
                    {job.status === 'failed' && ' · could not be read'}
                    {(job.status === 'pending' || job.status === 'running') && ' · being read…'}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
