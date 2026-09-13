import type { LucideIcon } from 'lucide-react'
import { Boxes, ListChecks, Ruler, Type } from 'lucide-react'
import type { TenderExtraction } from '../types'
import { TYPE_META } from '../lib/format'

function Stat({
  icon: Icon,
  value,
  label,
}: {
  icon: LucideIcon
  value: number
  label: string
}) {
  return (
    <div className="rounded-xl border border-ink-200/80 bg-white p-4">
      <Icon className="size-4 text-brand-600" />
      <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight text-ink-900">
        {value}
      </p>
      <p className="text-xs font-medium text-ink-500">{label}</p>
    </div>
  )
}

export function Stats({ extraction }: { extraction: TenderExtraction }) {
  const requirements = extraction.products.flatMap(
    (product) => product.technical_requirements,
  )

  const numeric = requirements.filter((requirement) =>
    requirement.requirement_type.startsWith('numeric'),
  ).length

  const withUnit = requirements.filter(
    (requirement) => requirement.unit !== null,
  ).length

  const byType = requirements.reduce<Record<string, number>>(
    (counts, requirement) => {
      counts[requirement.requirement_type] =
        (counts[requirement.requirement_type] ?? 0) + 1
      return counts
    },
    {},
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Boxes} value={extraction.products.length} label="Products" />
        <Stat
          icon={ListChecks}
          value={requirements.length}
          label="Technical requirements"
        />
        <Stat icon={Ruler} value={numeric} label="Numeric constraints" />
        <Stat icon={Type} value={withUnit} label="With explicit unit" />
      </div>

      <div className="rounded-xl border border-ink-200/80 bg-white p-4">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-500">
          Requirement types
        </p>

        <div className="flex h-2 overflow-hidden rounded-full bg-ink-100">
          {Object.entries(TYPE_META).map(([type, meta]) => {
            const count = byType[type] ?? 0
            if (!count) return null
            return (
              <div
                key={type}
                className={meta.dot}
                style={{ width: `${(count / requirements.length) * 100}%` }}
                title={`${meta.label}: ${count}`}
              />
            )
          })}
        </div>

        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          {Object.entries(TYPE_META).map(([type, meta]) => (
            <span
              key={type}
              className="inline-flex items-center gap-1.5 text-xs text-ink-600"
            >
              <span className={`size-2 rounded-full ${meta.dot}`} />
              {meta.label}
              <span className="font-semibold tabular-nums text-ink-900">
                {byType[type] ?? 0}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
