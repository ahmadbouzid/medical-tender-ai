import { useState } from 'react'
import { ArrowRight, BadgeCheck, ChevronDown, Info, Tag, Undo2 } from 'lucide-react'
import type { ItemMatch, ProductSpecification, ProductSummary } from '../../types'
import { countryName } from '../../lib/matching'
import { ChecksTable } from './ChecksTable'
import { ProductPicker } from './ProductPicker'
import { StatusBadge } from './StatusBadge'

interface Props {
  item: ItemMatch
  products: ProductSummary[]
  editable: boolean
  busy: boolean
  onChoose: (productKey: string | null) => void
  onReset: () => void
  onConfirm: () => void
  onUnconfirm: () => void
  onSaveSpecification: (specification: ProductSpecification) => Promise<void>
}

export function MatchRow({
  item,
  products,
  editable,
  busy,
  onChoose,
  onReset,
  onConfirm,
  onUnconfirm,
  onSaveSpecification,
}: Props) {
  const [open, setOpen] = useState(false)
  const { product } = item
  const origin = countryName(product?.origin_country ?? null)

  return (
    <article className="overflow-hidden rounded-2xl border border-ink-200/80 bg-white shadow-sm transition hover:shadow-md">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="grid w-full gap-3 px-5 py-4 text-left transition hover:bg-ink-50/60 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] md:items-center md:gap-5"
      >
        {/* What the tender asks for */}
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={item.status} />
            {item.confirmed_by_owner && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-1 text-[11px] font-medium text-brand-700 ring-1 ring-inset ring-brand-200">
                <BadgeCheck className="size-3.5" />
                Confirmed by you
              </span>
            )}
          </div>
          <p className="truncate font-semibold text-ink-900" title={item.product_name}>
            {item.product_name}
          </p>
          <p className="text-xs text-ink-500">
            {item.quantity !== null && <>Quantity {item.quantity.toLocaleString('en')} · </>}
            {item.requirements_total} requirement{item.requirements_total === 1 ? '' : 's'}
          </p>
        </div>

        <ArrowRight className="hidden size-4 text-ink-300 md:block" />

        {/* What we can offer */}
        <div className="min-w-0">
          {product ? (
            <>
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-400">
                Your product
              </p>
              <p className="truncate font-medium text-ink-900" title={product.designation}>
                {product.designation}
              </p>
              <p className="text-xs text-ink-500">
                {[product.brand, origin].filter(Boolean).join(' · ') || 'No brand recorded'}
              </p>
            </>
          ) : (
            <p className="text-sm text-ink-400">No matching product in your catalog</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 md:justify-end">
          {product && item.requirements_total > 0 && (
            <div className="w-28">
              <p className="text-right text-xs font-medium tabular-nums text-ink-600">
                {item.requirements_met} of {item.requirements_total} met
              </p>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-100">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${(item.requirements_met / item.requirements_total) * 100}%` }}
                />
              </div>
            </div>
          )}
          <ChevronDown
            className={`size-4 shrink-0 text-ink-400 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </div>
      </button>

      {open && (
        <div className="border-t border-ink-100">
          <div className="space-y-3 px-5 py-4">
            {editable ? (
              <ProductPicker
                item={item}
                products={products}
                busy={busy}
                onChoose={onChoose}
                onReset={onReset}
              />
            ) : (
              <p className="text-xs text-ink-500">
                This is an example tender: product choices can't be changed.
              </p>
            )}

            {item.product_type && (
              <p className="flex items-center gap-1.5 text-xs text-ink-500">
                <Tag className="size-3.5" />
                Identified as:{' '}
                <span className="font-medium text-ink-700">
                  {item.product_type === 'other'
                    ? 'a type of product not in your catalog'
                    : item.product_type}
                </span>
              </p>
            )}

            {editable && item.status === 'to_verify' && product && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3">
                <p className="min-w-0 flex-1 text-sm text-amber-900">
                  Checked this yourself? Confirm that <span className="font-semibold">{product.designation}</span> is
                  right for this item.
                </p>
                <button
                  type="button"
                  onClick={onConfirm}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-ink-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-ink-800 disabled:opacity-50"
                >
                  <BadgeCheck className="size-4" />
                  Confirm this match
                </button>
              </div>
            )}

            {editable && item.confirmed_by_owner && (
              <button
                type="button"
                onClick={onUnconfirm}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-ink-500 transition hover:bg-ink-100 hover:text-ink-900 disabled:opacity-50"
              >
                <Undo2 className="size-3.5" />
                Undo my confirmation
              </button>
            )}

            {item.note && (
              <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                <Info className="mt-0.5 size-4 shrink-0" />
                {item.note}
              </p>
            )}

            {!product && item.candidates.length === 0 && (
              <p className="text-sm text-ink-500">
                {item.product_type === 'other'
                  ? 'You don\'t sell this type of product.'
                  : 'No product of this type in your catalog has a similar name.'}{' '}
                If you do sell it, pick it from the list above.
              </p>
            )}
          </div>

          {product && item.checks.length > 0 && (
            <ChecksTable
              checks={item.checks}
              product={product}
              editable={editable}
              onSaveSpecification={onSaveSpecification}
            />
          )}
        </div>
      )}
    </article>
  )
}
