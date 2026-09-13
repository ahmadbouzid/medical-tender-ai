import { useState } from 'react'
import { ChevronDown, Package } from 'lucide-react'
import type { Product, TechnicalRequirement } from '../types'
import { RequirementTable } from './RequirementTable'

interface Props {
  product: Product
  /** Requirements left after the toolbar's search and type filters. */
  matching: TechnicalRequirement[]
  query: string
  defaultOpen?: boolean
}

export function ProductCard({
  product,
  matching,
  query,
  defaultOpen = false,
}: Props) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <article className="overflow-hidden rounded-2xl border border-ink-200/80 bg-white shadow-sm transition hover:shadow-md">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-ink-50/60"
      >
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
          <Package className="size-5" strokeWidth={1.9} />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold tracking-tight text-ink-900">
            {product.product_name}
          </h3>
          <p className="mt-0.5 text-xs text-ink-500">
            {matching.length} requirement{matching.length === 1 ? '' : 's'}
            {query && matching.length !== product.technical_requirements.length
              ? ` of ${product.technical_requirements.length}`
              : ''}
          </p>
        </div>

        {product.quantity !== null && (
          <span className="hidden shrink-0 rounded-lg bg-ink-100 px-2.5 py-1 text-xs font-medium tabular-nums text-ink-700 sm:block">
            Qty {product.quantity}
          </span>
        )}

        <ChevronDown
          className={`size-4 shrink-0 text-ink-400 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && <RequirementTable requirements={matching} query={query} />}
    </article>
  )
}
