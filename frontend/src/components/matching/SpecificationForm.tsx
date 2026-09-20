import { useState } from 'react'
import { Loader2, Save, X } from 'lucide-react'
import type { ProductSpecification, ProductSummary, RequirementCheck } from '../../types'
import { humanize } from '../../lib/format'

interface Props {
  check: RequirementCheck
  product: ProductSummary
  onSave: (specification: ProductSpecification) => Promise<void>
  onCancel: () => void
}

const inputClass =
  'rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100'

/** Prefilled with what the tender asks; the owner enters the product's real value. */
export function SpecificationForm({ check, product, onSave, onCancel }: Props) {
  const kind = check.requirement_type
  const numeric = kind.startsWith('numeric')

  const [value, setValue] = useState(() =>
    kind === 'numeric_range' ? '' : String(check.required_value ?? ''),
  )
  const [min, setMin] = useState(String(check.required_min ?? ''))
  const [max, setMax] = useState(String(check.required_max ?? ''))
  const [unit, setUnit] = useState(check.required_unit ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Save under the name the catalog already uses, so the new value replaces it.
  const name = check.product_attribute ?? check.parameter

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    let specification: ProductSpecification
    if (kind === 'numeric_range') {
      if (min === '' || max === '' || Number(min) > Number(max)) {
        setError('Enter a minimum and a maximum.')
        return
      }
      specification = { name, min: Number(min), max: Number(max), unit: unit || null }
    } else if (numeric) {
      if (value === '' || Number.isNaN(Number(value))) {
        setError('Enter a number.')
        return
      }
      specification = { name, value: Number(value), unit: unit || null }
    } else if (kind === 'boolean') {
      specification = { name, value: value === 'true' }
    } else {
      if (!value.trim()) {
        setError('Enter a value.')
        return
      }
      specification = { name, value: value.trim() }
    }

    setSaving(true)
    try {
      await onSave(specification)
    } catch (cause) {
      setError((cause as Error).message)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/50 p-4">
      <p className="text-sm text-ink-700">
        What is the <span className="font-semibold">{humanize(check.parameter).toLowerCase()}</span> of{' '}
        <span className="font-semibold">{product.designation}</span>?
      </p>

      <div className="flex flex-wrap items-end gap-2">
        {kind === 'numeric_range' ? (
          <>
            <input aria-label="Minimum" className={`${inputClass} w-24`} inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder="Min" />
            <span className="pb-2 text-sm text-ink-500">to</span>
            <input aria-label="Maximum" className={`${inputClass} w-24`} inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} placeholder="Max" />
          </>
        ) : numeric ? (
          <input aria-label="Value" className={`${inputClass} w-28`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        ) : kind === 'boolean' ? (
          <select aria-label="Value" className={inputClass} value={value} onChange={(e) => setValue(e.target.value)}>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        ) : (
          <input aria-label="Value" className={`${inputClass} min-w-0 flex-1`} value={value} onChange={(e) => setValue(e.target.value)} />
        )}

        {numeric && (
          <input aria-label="Unit" className={`${inputClass} w-24`} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Unit" />
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-ink-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-ink-800 disabled:opacity-50"
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Save to product
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-sm text-ink-500 transition hover:bg-ink-100 hover:text-ink-900"
        >
          <X className="size-4" />
          Cancel
        </button>
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}

      <p className="text-xs text-ink-500">
        This is saved to the product and reused for every future tender. The rules then check it
        again, so a value that doesn't meet the requirement will still show as not met.
      </p>
    </form>
  )
}
