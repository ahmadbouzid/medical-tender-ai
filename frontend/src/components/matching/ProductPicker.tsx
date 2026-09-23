import { RotateCcw } from 'lucide-react'
import type { ItemMatch, ProductSummary } from '../../types'

const NO_PRODUCT = '__none__'

function closeness(similarity: number): string {
  if (similarity >= 90) return 'almost the same name'
  if (similarity >= 80) return 'very similar name'
  return 'similar name'
}

interface Props {
  item: ItemMatch
  products: ProductSummary[]
  busy: boolean
  onChoose: (productKey: string | null) => void
  onReset: () => void
}

export function ProductPicker({ item, products, busy, onChoose, onReset }: Props) {
  const suggested = new Set(item.candidates.map((candidate) => candidate.product.key))
  const current = item.product?.key ?? NO_PRODUCT

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={`picker-${item.index}`} className="text-sm font-medium text-ink-700">
        Matched product
      </label>

      <select
        id={`picker-${item.index}`}
        value={current}
        disabled={busy}
        onChange={(event) =>
          onChoose(event.target.value === NO_PRODUCT ? null : event.target.value)
        }
        className="min-w-0 max-w-full flex-1 rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100 disabled:opacity-50 sm:max-w-2xl"
      >
        {item.candidates.length > 0 && (
          <optgroup label="Suggested">
            {item.candidates.map((candidate) => (
              <option key={candidate.product.key} value={candidate.product.key}>
                {candidate.product.designation} — {closeness(candidate.similarity)}
              </option>
            ))}
          </optgroup>
        )}

        <optgroup label="All products">
          {products
            .filter((product) => !suggested.has(product.key))
            .map((product) => (
              <option key={product.key} value={product.key}>
                {product.designation}
                {product.brand ? ` · ${product.brand}` : ''}
              </option>
            ))}
        </optgroup>

        <option value={NO_PRODUCT}>No product in my catalog fits</option>
      </select>

      {item.chosen_by === 'owner' && (
        <>
          <span className="rounded-md bg-brand-50 px-2 py-1 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-200">
            Chosen by you
          </span>
          <button
            type="button"
            onClick={onReset}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-ink-500 transition hover:bg-ink-100 hover:text-ink-900 disabled:opacity-50"
          >
            <RotateCcw className="size-3.5" />
            Use the suggestion
          </button>
        </>
      )}
    </div>
  )
}
