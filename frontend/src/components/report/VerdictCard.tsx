import { AlertTriangle, UserPen } from 'lucide-react'
import type { DecisionReport } from '../../types'
import { DECISION_META } from '../../lib/report'

function Figure({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="rounded-xl bg-white/70 px-3 py-2.5 ring-1 ring-inset ring-black/5">
      <p className="text-2xl font-semibold tabular-nums tracking-tight text-ink-900">
        {value.toLocaleString('en')}
      </p>
      <p className="text-xs font-medium text-ink-700">{label}</p>
      <p className="text-[11px] text-ink-500">{hint}</p>
    </div>
  )
}

export function VerdictCard({ report }: { report: DecisionReport }) {
  const meta = DECISION_META[report.verdict]
  const Icon = meta.icon
  const { figures } = report

  return (
    <section className={`break-inside-avoid rounded-2xl border p-6 ${meta.card}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">Recommendation</p>

      <div className="mt-2 flex items-center gap-3">
        <Icon className={`size-9 shrink-0 ${meta.accent}`} />
        <h3 className={`text-3xl font-semibold tracking-tight ${meta.accent}`}>{meta.label}</h3>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-ink-700">{report.summary}</p>

      {report.overridden ? (
        <p className="mt-3 inline-flex items-start gap-2 rounded-lg bg-white/80 px-3 py-2 text-sm text-ink-700 ring-1 ring-inset ring-black/5">
          <UserPen className="mt-0.5 size-4 shrink-0 text-brand-600" />
          <span>
            <span className="font-medium">Changed by the owner.</span> The fixed rules say{' '}
            <span className="font-medium">“{DECISION_META[report.rule_verdict].label}”</span>.
          </span>
        </p>
      ) : (
        <p className="mt-1 text-xs text-ink-500">Decided by the fixed rules below.</p>
      )}

      {report.rules_changed_since_override && (
        <p className="mt-2 flex items-start gap-2 text-sm text-amber-800 print:hidden">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          The matching results changed since you set this verdict — check that it still applies.
        </p>
      )}

      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Figure label="Tender lines" value={figures.tender_lines} hint="in the whole tender" />
        <Figure label="In your catalog" value={figures.in_catalog} hint="counted for the verdict" />
        <Figure label="Bid on" value={figures.compliant} hint={`${figures.confirmed_percent}% compliant`} />
        <Figure label="Check first" value={figures.to_verify} hint="to verify" />
        <Figure label="Gaps" value={figures.not_compliant} hint="not compliant" />
        <Figure label="Outside catalog" value={figures.outside_catalog} hint="not counted" />
      </div>
    </section>
  )
}
