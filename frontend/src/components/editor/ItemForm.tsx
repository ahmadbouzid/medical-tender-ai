import { useState, type FormEvent } from 'react'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import type { ItemInput, RequirementInput, RequirementType } from '../../types'
import { KINDS, KIND_LABELS, isNumericKind } from '../../lib/editor'
import { humanize } from '../../lib/format'

interface Draft {
  key: number
  original_index: number | null
  parameter: string
  requirement_type: RequirementType
  value: string
  yes: boolean
  min: string
  max: string
  unit: string
  original_requirement: string
}

interface Props {
  initial: ItemInput
  productTypes: string[]
  parameters: string[]
  submitLabel: string
  onSubmit: (item: ItemInput) => Promise<void>
  onCancel: () => void
}

let nextKey = 0

function toDraft(requirement: RequirementInput): Draft {
  const { value } = requirement
  return {
    key: nextKey++,
    original_index: requirement.original_index,
    // Shown with spaces; the server turns it back into the stored name.
    parameter: requirement.parameter.replaceAll('_', ' '),
    requirement_type: requirement.requirement_type,
    value: typeof value === 'boolean' || value === null ? '' : String(value),
    yes: value !== false,
    min: requirement.min_value?.toString() ?? '',
    max: requirement.max_value?.toString() ?? '',
    unit: requirement.unit ?? '',
    original_requirement: requirement.original_requirement ?? '',
  }
}

/** Accepts "7,5" as well as "7.5". */
function parseNumber(text: string): number | null {
  const number = Number(text.trim().replace(',', '.'))
  return text.trim() && Number.isFinite(number) ? number : null
}

const input =
  'w-full rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm text-ink-900 outline-none transition placeholder:text-ink-400 focus:border-brand-400 focus:ring-2 focus:ring-brand-100'

const label = 'mb-1 block text-xs font-medium text-ink-500'

export function ItemForm({
  initial,
  productTypes,
  parameters,
  submitLabel,
  onSubmit,
  onCancel,
}: Props) {
  const [name, setName] = useState(initial.product_name)
  const [quantity, setQuantity] = useState(initial.quantity?.toString() ?? '')
  const [type, setType] = useState(initial.product_type ?? '')
  const [drafts, setDrafts] = useState(() => initial.requirements.map(toDraft))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const typeOptions =
    type && !productTypes.includes(type) ? [...productTypes, type] : productTypes

  function change(key: number, patch: Partial<Draft>) {
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)),
    )
  }

  function addRequirement() {
    setDrafts((current) => [
      ...current,
      toDraft({
        original_index: null,
        parameter: '',
        requirement_type: 'numeric_exact',
        value: null,
        min_value: null,
        max_value: null,
        unit: null,
        original_requirement: null,
      }),
    ])
  }

  /** Builds the item, or returns a message for the first invalid field. */
  function build(): ItemInput | string {
    if (!name.trim()) return 'Give the item a name.'

    const parsedQuantity = quantity.trim() ? parseNumber(quantity) : null
    if (quantity.trim() && (parsedQuantity === null || !Number.isInteger(parsedQuantity) || parsedQuantity < 0)) {
      return 'The quantity must be a whole number.'
    }

    const requirements: RequirementInput[] = []
    for (const [position, draft] of drafts.entries()) {
      const title = `Requirement ${position + 1}${draft.parameter ? ` (${humanize(draft.parameter)})` : ''}`
      if (!draft.parameter.trim()) return `${title}: give it a name.`

      const kind = draft.requirement_type
      let value: RequirementInput['value'] = null
      let min: number | null = null
      let max: number | null = null

      if (kind === 'numeric_range') {
        min = parseNumber(draft.min)
        max = parseNumber(draft.max)
        if (min === null || max === null) return `${title}: enter both numbers.`
        if (min > max) return `${title}: the first number must be the smaller one.`
      } else if (isNumericKind(kind)) {
        value = parseNumber(draft.value)
        if (value === null) return `${title}: enter a number.`
      } else if (kind === 'boolean') {
        value = draft.yes
      } else {
        if (!draft.value.trim()) return `${title}: enter a description.`
        value = draft.value
      }

      requirements.push({
        original_index: draft.original_index,
        parameter: draft.parameter,
        requirement_type: kind,
        value,
        min_value: min,
        max_value: max,
        unit: kind === 'boolean' ? null : draft.unit || null,
        original_requirement: draft.original_requirement || null,
      })
    }

    return {
      product_name: name,
      product_type: type || null,
      quantity: parsedQuantity,
      requirements,
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const item = build()
    if (typeof item === 'string') {
      setError(item)
      return
    }

    setSaving(true)
    setError(null)
    try {
      await onSubmit(item)
    } catch (cause) {
      setError((cause as Error).message)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 bg-ink-50/50 px-5 py-4">
      <datalist id="known-parameters">
        {parameters.map((parameter) => (
          <option key={parameter} value={parameter.replaceAll('_', ' ')} />
        ))}
      </datalist>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.3fr)]">
        <label>
          <span className={label}>Item name, as written in the tender</span>
          <input value={name} onChange={(event) => setName(event.target.value)} className={input} />
        </label>
        <label>
          <span className={label}>Quantity</span>
          <input
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            inputMode="numeric"
            className={input}
          />
        </label>
        <label>
          <span className={label}>Product type (used to find your product)</span>
          <select value={type} onChange={(event) => setType(event.target.value)} className={input}>
            <option value="">Not set</option>
            {typeOptions.map((option) => (
              <option key={option} value={option}>
                {option === 'other' ? 'Other (not a product I sell)' : option}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">
          Technical requirements
        </p>

        {drafts.length === 0 && (
          <p className="mb-2 text-sm text-ink-500">No requirements. Add one if the tender lists any.</p>
        )}

        <ul className="space-y-2">
          {drafts.map((draft) => {
            const kind = draft.requirement_type
            return (
              <li key={draft.key} className="rounded-xl border border-ink-200 bg-white p-3">
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,0.8fr)_auto] sm:items-end">
                  <label>
                    <span className={label}>What</span>
                    <input
                      value={draft.parameter}
                      onChange={(event) => change(draft.key, { parameter: event.target.value })}
                      list="known-parameters"
                      placeholder="e.g. length"
                      className={input}
                    />
                  </label>
                  <label>
                    <span className={label}>Kind</span>
                    <select
                      value={kind}
                      onChange={(event) =>
                        change(draft.key, { requirement_type: event.target.value as RequirementType })
                      }
                      className={input}
                    >
                      {KINDS.map((option) => (
                        <option key={option} value={option}>
                          {KIND_LABELS[option]}
                        </option>
                      ))}
                    </select>
                  </label>

                  {kind === 'numeric_range' ? (
                    <div className="flex items-end gap-1.5">
                      <label className="flex-1">
                        <span className={label}>From</span>
                        <input value={draft.min} onChange={(event) => change(draft.key, { min: event.target.value })} inputMode="decimal" className={input} />
                      </label>
                      <label className="flex-1">
                        <span className={label}>To</span>
                        <input value={draft.max} onChange={(event) => change(draft.key, { max: event.target.value })} inputMode="decimal" className={input} />
                      </label>
                    </div>
                  ) : kind === 'boolean' ? (
                    <label>
                      <span className={label}>Required?</span>
                      <select
                        value={draft.yes ? 'yes' : 'no'}
                        onChange={(event) => change(draft.key, { yes: event.target.value === 'yes' })}
                        className={input}
                      >
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </label>
                  ) : (
                    <label>
                      <span className={label}>{isNumericKind(kind) ? 'Number' : 'Description (in English)'}</span>
                      <input
                        value={draft.value}
                        onChange={(event) => change(draft.key, { value: event.target.value })}
                        inputMode={isNumericKind(kind) ? 'decimal' : 'text'}
                        placeholder={isNumericKind(kind) ? 'e.g. 7' : 'e.g. medium'}
                        className={input}
                      />
                    </label>
                  )}

                  <label>
                    <span className={label}>Unit</span>
                    <input
                      value={kind === 'boolean' ? '' : draft.unit}
                      onChange={(event) => change(draft.key, { unit: event.target.value })}
                      disabled={kind === 'boolean'}
                      placeholder={kind === 'boolean' ? '—' : 'e.g. cm'}
                      className={`${input} disabled:bg-ink-50`}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => setDrafts((current) => current.filter((entry) => entry.key !== draft.key))}
                    className="inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-sm text-ink-500 transition hover:bg-red-50 hover:text-red-700"
                    aria-label="Delete requirement"
                    title="Delete requirement"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>

                <label className="mt-2 block">
                  <span className={label}>Wording in the tender (optional)</span>
                  <input
                    value={draft.original_requirement}
                    onChange={(event) => change(draft.key, { original_requirement: event.target.value })}
                    placeholder="e.g. 7*4 m"
                    className={input}
                  />
                </label>
              </li>
            )
          })}
        </ul>

        <button
          type="button"
          onClick={addRequirement}
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-brand-700 transition hover:bg-brand-50"
        >
          <Plus className="size-4" />
          Add a requirement
        </button>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-ink-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-ink-800 disabled:opacity-50"
        >
          {saving && <Loader2 className="size-4 animate-spin" />}
          {submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg px-3 py-2 text-sm font-medium text-ink-600 transition hover:bg-ink-100"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
