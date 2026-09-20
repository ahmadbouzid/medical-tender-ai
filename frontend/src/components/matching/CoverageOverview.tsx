import { CircleHelp, ShieldCheck } from 'lucide-react'
import type { CoverageSummary, MatchStatus } from '../../types'
import { STATUS_META, STATUS_ORDER } from '../../lib/matching'

interface Props {
  summary: CoverageSummary
  filter: MatchStatus | null
  onFilter: (status: MatchStatus | null) => void
}

function Figure({
  icon: Icon,
  title,
  percent,
  detail,
  accent,
  footnote,
}: {
  icon: typeof ShieldCheck
  title: string
  percent: number
  detail: string
  accent: string
  footnote?: string
}) {
  return (
    <div className="rounded-2xl border border-ink-200/80 bg-white p-5">
      <div className="flex items-center gap-2 text-sm font-medium text-ink-600">
        <Icon className={`size-4 ${accent}`} />
        {title}
      </div>
      <p className="mt-2 text-4xl font-semibold tabular-nums tracking-tight text-ink-900">
        {percent}%
      </p>
      <p className="mt-1 text-sm text-ink-500">{detail}</p>
      {footnote && <p className="mt-2 text-xs text-ink-400">{footnote}</p>}
    </div>
  )
}

export function CoverageOverview({ summary, filter, onFilter }: Props) {
  const { total } = summary

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Figure
          icon={ShieldCheck}
          title="Confirmed coverage"
          percent={summary.confirmed_percent}
          detail={`${summary.compliant} of ${total} items fully meet the requirements`}
          accent="text-emerald-600"
        />
        <Figure
          icon={CircleHelp}
          title="Still to verify"
          percent={summary.to_verify_percent}
          detail={
            summary.to_verify
              ? `${summary.to_verify} of ${total} items need checking`
              : 'Nothing left to check'
          }
          footnote={
            summary.to_verify
              ? `Up to ${summary.potential_percent}% coverage if they all check out`
              : undefined
          }
          accent="text-amber-500"
        />
      </div>

      <div className="rounded-2xl border border-ink-200/80 bg-white p-4">
        <div className="flex h-3 overflow-hidden rounded-full bg-ink-100">
          {STATUS_ORDER.map((status) => {
            const count = summary[status]
            if (!count) return null
            return (
              <div
                key={status}
                className={STATUS_META[status].bar}
                style={{ width: `${(count / total) * 100}%` }}
                title={`${STATUS_META[status].label}: ${count}`}
              />
            )
          })}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onFilter(null)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              filter === null
                ? 'bg-ink-900 text-white'
                : 'text-ink-600 hover:bg-ink-100'
            }`}
          >
            All items <span className="tabular-nums opacity-70">{total}</span>
          </button>

          {STATUS_ORDER.map((status) => {
            const meta = STATUS_META[status]
            const active = filter === status
            return (
              <button
                key={status}
                type="button"
                onClick={() => onFilter(active ? null : status)}
                disabled={!summary[status]}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ring-inset transition disabled:opacity-40 ${
                  active ? meta.badge : 'text-ink-600 ring-transparent hover:bg-ink-100'
                }`}
              >
                <span className={`size-2.5 rounded-full ${meta.bar}`} />
                {meta.label}
                <span className="tabular-nums opacity-70">{summary[status]}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
