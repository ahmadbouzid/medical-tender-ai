import type { LucideIcon } from 'lucide-react'
import { Boxes, ClipboardCheck, ListChecks, PackageCheck } from 'lucide-react'
import type { EditorSummary, TenderExtraction } from '../types'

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
        {value.toLocaleString('en')}
      </p>
      <p className="text-xs font-medium text-ink-500">{label}</p>
    </div>
  )
}

interface Props {
  extraction: TenderExtraction
  summary: EditorSummary
}

export function Stats({ extraction, summary }: Props) {
  const requirements = extraction.products.reduce(
    (count, product) => count + product.technical_requirements.length,
    0,
  )

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat icon={Boxes} value={summary.total} label="Items in the tender" />
      <Stat icon={PackageCheck} value={summary.in_catalog} label="Items you sell" />
      <Stat icon={ListChecks} value={requirements} label="Requirements listed" />
      <Stat
        icon={ClipboardCheck}
        value={summary.in_catalog - summary.in_catalog_reviewed}
        label="Your items left to review"
      />
    </div>
  )
}
