import { useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  MinusCircle,
  PackageCheck,
  XCircle,
} from 'lucide-react'
import type { DecisionReport, ItemMatch, RequirementCheck, Verdict } from '../../types'
import { countryName } from '../../lib/matching'
import { DECISION_META, lines } from '../../lib/report'

function Section({
  icon: Icon,
  accent,
  title,
  subtitle,
  children,
}: {
  icon: LucideIcon
  accent: string
  title: string
  subtitle: string
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-ink-200/80 bg-white print:break-inside-auto">
      <header className="break-after-avoid border-b border-ink-100 px-5 py-3.5">
        <h3 className="flex items-center gap-2 font-semibold text-ink-900">
          <Icon className={`size-4 ${accent}`} />
          {title}
        </h3>
        <p className="mt-0.5 text-sm text-ink-500">{subtitle}</p>
      </header>
      {children}
    </section>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-6 text-center text-sm text-ink-400">{children}</p>
}

function lineNumber(item: ItemMatch) {
  return <span className="tabular-nums text-ink-400">{item.index + 1}</span>
}

function quantity(item: ItemMatch) {
  return item.quantity === null ? '—' : item.quantity.toLocaleString('en')
}

// ============================================================
// Lines to bid on
// ============================================================

export function BidLines({ items }: { items: ItemMatch[] }) {
  return (
    <Section
      icon={PackageCheck}
      accent="text-emerald-600"
      title={`Lines to bid on · ${items.length}`}
      subtitle="Your product meets every requirement of these tender lines."
    >
      {items.length === 0 ? (
        <Empty>No line is confirmed compliant yet.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-ink-50/70 text-left text-xs font-medium uppercase tracking-wide text-ink-500">
              <tr>
                <th className="px-5 py-2">Line</th>
                <th className="px-3 py-2">Tender item</th>
                <th className="px-3 py-2 text-right">Quantity</th>
                <th className="px-3 py-2">Your product</th>
                <th className="px-5 py-2">Brand · origin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {items.map((item) => (
                <tr key={item.index} className="break-inside-avoid align-top">
                  <td className="px-5 py-2.5">{lineNumber(item)}</td>
                  <td className="px-3 py-2.5 text-ink-900">{item.product_name}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{quantity(item)}</td>
                  <td className="px-3 py-2.5 text-ink-900">
                    {item.product?.designation}
                    {item.confirmed_by_owner && (
                      <span className="ml-1.5 inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-brand-700">
                        <BadgeCheck className="size-3.5" /> confirmed by owner
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-2.5 text-ink-600">
                    {[item.product?.brand, countryName(item.product?.origin_country ?? null)]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  )
}

// ============================================================
// Checks and gaps
// ============================================================

function CheckLine({ check }: { check: RequirementCheck }) {
  return (
    <li className="grid gap-x-4 gap-y-0.5 py-2 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-wide text-ink-400">Tender asks</p>
        <p className="text-ink-900">{check.requirement_text}</p>
        {check.original_requirement && (
          <p className="text-xs text-ink-400">“{check.original_requirement}”</p>
        )}
      </div>
      <div>
        <p className="text-[11px] font-medium uppercase tracking-wide text-ink-400">Your product</p>
        <p className="text-ink-900">{check.product_value_text ?? 'Not recorded in your catalog'}</p>
        <p className="text-xs text-ink-500">{check.reason}</p>
      </div>
    </li>
  )
}

function IssueList({ items, verdict }: { items: ItemMatch[]; verdict: Verdict }) {
  return (
    <ul className="divide-y divide-ink-100">
      {items.map((item) => {
        const checks = item.checks.filter((check) => check.verdict === verdict)
        return (
          <li key={item.index} className="break-inside-avoid px-5 py-3.5">
            <p className="font-medium text-ink-900">
              {lineNumber(item)} · {item.product_name}
              <span className="font-normal text-ink-500"> — quantity {quantity(item)}</span>
            </p>
            <p className="text-sm text-ink-500">
              Your product: <span className="text-ink-700">{item.product?.designation}</span>
            </p>
            {checks.length > 0 ? (
              <ul className="mt-1 divide-y divide-dashed divide-ink-100">
                {checks.map((check, position) => (
                  <CheckLine key={position} check={check} />
                ))}
              </ul>
            ) : (
              item.note && <p className="mt-1.5 text-sm text-ink-600">{item.note}</p>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function CheckLines({ items }: { items: ItemMatch[] }) {
  return (
    <Section
      icon={CircleHelp}
      accent="text-amber-500"
      title={`Check before bidding · ${items.length}`}
      subtitle="Nothing fails on these lines, but some requirements cannot be confirmed from your catalog."
    >
      {items.length === 0 ? (
        <Empty>Nothing left to check.</Empty>
      ) : (
        <IssueList items={items} verdict="to_verify" />
      )}
    </Section>
  )
}

export function GapLines({ items }: { items: ItemMatch[] }) {
  return (
    <Section
      icon={XCircle}
      accent="text-red-600"
      title={`Gaps · ${items.length}`}
      subtitle="You have a product for these lines, but it fails at least one requirement. Skip them or offer another product."
    >
      {items.length === 0 ? (
        <Empty>No gaps: none of your matched products fails a requirement.</Empty>
      ) : (
        <IssueList items={items} verdict="not_met" />
      )}
    </Section>
  )
}

// ============================================================
// How it was decided
// ============================================================

export function DecisionRules({ report }: { report: DecisionReport }) {
  const levels = ['recommended', 'bid_after_checks'] as const

  return (
    <Section
      icon={BookOpen}
      accent="text-brand-600"
      title="How it was decided"
      subtitle="Fixed rules: the same matching results always give the same recommendation."
    >
      <div className="space-y-4 px-5 py-4 text-sm">
        {levels.map((level) => {
          const meta = DECISION_META[level]
          const rules = report.rules.filter((rule) => rule.verdict === level)
          const passed = rules.every((rule) => rule.passed)
          return (
            <div key={level} className="break-inside-avoid">
              <p className="flex items-center gap-2 font-medium text-ink-900">
                <span className={`size-2.5 rounded-full ${meta.dot}`} />
                “{meta.label}” when all of these are true
                <span className={`text-xs ${passed ? 'text-emerald-700' : 'text-ink-400'}`}>
                  {passed ? '— all met' : '— not all met'}
                </span>
              </p>
              <ul className="mt-1.5 space-y-1 pl-4.5">
                {rules.map((rule) => {
                  const Icon = rule.passed ? CheckCircle2 : XCircle
                  return (
                    <li key={rule.condition} className="flex items-start gap-2 text-ink-600">
                      <Icon
                        className={`mt-0.5 size-4 shrink-0 ${rule.passed ? 'text-emerald-600' : 'text-red-500'}`}
                      />
                      <span>
                        {rule.condition}{' '}
                        <span className="text-ink-400">— this tender: {rule.actual}</span>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}

        <p className="flex items-center gap-2 font-medium text-ink-900">
          <span className={`size-2.5 rounded-full ${DECISION_META.not_recommended.dot}`} />
          “{DECISION_META.not_recommended.label}” otherwise
        </p>

        <ul className="list-disc space-y-1 border-t border-ink-100 pt-3 pl-4 text-ink-500 marker:text-ink-300">
          <li>
            Only the {lines(report.figures.in_catalog)} where you have a product are counted. The{' '}
            {lines(report.figures.outside_catalog)} outside your catalog don’t lower the score —
            you can bid on part of a tender.
          </li>
          <li>Percentages are rounded down, so a threshold is never reached by rounding.</li>
          <li>
            A line is compliant only when every requirement is met (see the Product matching tab
            for the rules). Prices are not considered.
          </li>
          {report.overridden && (
            <li>
              The owner changed the verdict from “{DECISION_META[report.rule_verdict].label}” to “
              {DECISION_META[report.verdict].label}”.
            </li>
          )}
        </ul>
      </div>
    </Section>
  )
}

// ============================================================
// Lines outside the catalog
// ============================================================

export function OutsideCatalog({ items }: { items: ItemMatch[] }) {
  const [open, setOpen] = useState(false)

  return (
    <section className={`rounded-2xl border border-ink-200/80 bg-white ${open ? '' : 'print:hidden'}`}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-start gap-2 px-5 py-3.5 text-left"
      >
        <MinusCircle className="mt-0.5 size-4 shrink-0 text-ink-400" />
        <span className="flex-1">
          <span className="font-semibold text-ink-900">
            Lines outside your catalog · {items.length}
          </span>
          <span className="block text-sm text-ink-500">
            No product of yours fits these lines. Not counted in the recommendation.
            <span className="print:hidden"> Included in the printout only when expanded.</span>
          </span>
        </span>
        <ChevronDown
          className={`mt-1 size-4 text-ink-400 transition-transform print:hidden ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open &&
        (items.length === 0 ? (
          <Empty>Every tender line matches one of your products.</Empty>
        ) : (
          <ol className="columns-1 gap-8 border-t border-ink-100 px-5 py-3 text-sm sm:columns-2 print:columns-2 print:text-xs">
            {items.map((item) => (
              <li key={item.index} className="break-inside-avoid py-0.5 text-ink-700">
                {lineNumber(item)} · {item.product_name}
                {item.quantity !== null && (
                  <span className="text-ink-400"> ({quantity(item)})</span>
                )}
              </li>
            ))}
          </ol>
        ))}
    </section>
  )
}
