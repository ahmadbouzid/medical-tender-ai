import { useMemo, useState } from 'react'
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  FileCheck2,
  Hash,
  Search,
} from 'lucide-react'
import type { Job, RequirementType } from '../types'
import { TYPE_META } from '../lib/format'
import { ProductCard } from './ProductCard'
import { Stats } from './Stats'

const TYPES = Object.keys(TYPE_META) as RequirementType[]

export function ExtractionView({ job }: { job: Job }) {
  const [query, setQuery] = useState('')
  const [types, setTypes] = useState<RequirementType[]>([])
  const [expanded, setExpanded] = useState(true)
  const [expandVersion, setExpandVersion] = useState(0)

  const extraction = job.result!

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()

    return extraction.products.map((product) => ({
      product,
      matching: product.technical_requirements.filter((requirement) => {
        if (types.length && !types.includes(requirement.requirement_type)) {
          return false
        }

        if (!needle) return true

        return `${requirement.parameter} ${
          requirement.original_requirement ?? ''
        } ${requirement.value ?? ''} ${requirement.unit ?? ''}`
          .toLowerCase()
          .includes(needle)
      }),
    }))
  }, [extraction.products, query, types])

  const visible = filtered.filter(
    (entry) => entry.matching.length > 0 || (!query && !types.length),
  )

  function toggleType(type: RequirementType) {
    setTypes((current) =>
      current.includes(type)
        ? current.filter((value) => value !== type)
        : [...current, type],
    )
  }

  function download() {
    const blob = new Blob([JSON.stringify(extraction, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${job.id}-extraction.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="animate-rise space-y-6">
      {/* Tender identity */}
      <div className="rounded-2xl border border-ink-200/80 bg-gradient-to-br from-ink-900 to-ink-800 p-6 text-white shadow-lg shadow-ink-900/10">
        <div className="flex items-center gap-2 text-xs font-medium text-brand-300">
          <FileCheck2 className="size-3.5" />
          Schema-validated extraction
        </div>

        <h2 className="mt-2.5 text-xl font-semibold leading-snug tracking-tight">
          {extraction.tender.title ?? 'Untitled tender'}
        </h2>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-ink-300">
          {extraction.tender.reference && (
            <span className="inline-flex items-center gap-1.5">
              <Hash className="size-3.5" />
              <span className="font-mono text-[13px]">
                {extraction.tender.reference}
              </span>
            </span>
          )}
          <span className="truncate">{job.filename}</span>
        </div>
      </div>

      <Stats extraction={extraction} />

      {/* Toolbar */}
      <div className="sticky top-[65px] z-20 -mx-1 rounded-xl border border-ink-200/80 bg-white/90 p-2.5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search parameters, values, source wording…"
              className="w-full rounded-lg border border-ink-200 bg-ink-50/60 py-2 pl-9 pr-3 text-sm text-ink-900 outline-none transition placeholder:text-ink-400 focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-100"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setExpanded((value) => !value)
              setExpandVersion((value) => value + 1)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm font-medium text-ink-700 transition hover:bg-ink-50"
          >
            {expanded ? (
              <ChevronsDownUp className="size-4" />
            ) : (
              <ChevronsUpDown className="size-4" />
            )}
            {expanded ? 'Collapse all' : 'Expand all'}
          </button>

          <button
            type="button"
            onClick={download}
            className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm font-medium text-ink-700 transition hover:bg-ink-50"
          >
            <Download className="size-4" />
            JSON
          </button>
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {TYPES.map((type) => {
            const meta = TYPE_META[type]
            const active = types.includes(type)

            return (
              <button
                key={type}
                type="button"
                onClick={() => toggleType(type)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium ring-1 ring-inset transition ${
                  active
                    ? meta.classes
                    : 'bg-white text-ink-500 ring-ink-200 hover:bg-ink-50'
                }`}
              >
                <span className={`size-1.5 rounded-full ${meta.dot}`} />
                {meta.label}
              </button>
            )
          })}

          {(types.length > 0 || query) && (
            <button
              type="button"
              onClick={() => {
                setTypes([])
                setQuery('')
              }}
              className="rounded-md px-2 py-1 text-[11px] font-medium text-ink-500 underline underline-offset-2 transition hover:text-ink-900"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Products */}
      <div className="space-y-3">
        {visible.map(({ product, matching }) => (
          <ProductCard
            key={`${product.product_name}-${expandVersion}`}
            product={product}
            matching={matching}
            query={query.trim()}
            defaultOpen={expanded}
          />
        ))}

        {visible.length === 0 && (
          <p className="rounded-2xl border border-dashed border-ink-200 bg-white px-6 py-10 text-center text-sm text-ink-500">
            No product has a requirement matching the current filters.
          </p>
        )}
      </div>
    </div>
  )
}
