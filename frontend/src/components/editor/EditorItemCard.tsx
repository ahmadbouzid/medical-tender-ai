import { useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  Ban,
  Check,
  ChevronDown,
  Loader2,
  Pencil,
  RotateCcw,
  Undo2,
} from 'lucide-react'
import type { EditorItem, ItemInput } from '../../types'
import {
  describeRequirement,
  restoreRequirement,
  toItemInput,
  toRequirementInput,
} from '../../lib/editor'
import { StatusBadge } from '../matching/StatusBadge'
import { ItemForm } from './ItemForm'

interface Props {
  item: EditorItem
  editable: boolean
  productTypes: string[]
  parameters: string[]
  onSave: (item: ItemInput) => Promise<void>
  onUndoAll: () => Promise<void>
  onExclude: (value: boolean) => Promise<void>
  onReview: (value: boolean) => Promise<void>
}

function Tag({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${className}`}>
      {children}
    </span>
  )
}

const EDITED = 'bg-violet-50 text-violet-700 ring-violet-200'

function typeLabel(type: string | null): string {
  if (!type) return 'type not set'
  return type === 'other' ? 'not a product you sell' : type
}

export function EditorItemCard({
  item,
  editable,
  productTypes,
  parameters,
  onSave,
  onUndoAll,
  onExclude,
  onReview,
}: Props) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const nameChanged = !item.added && item.original_name !== item.product_name
  const typeChanged = !item.added && item.original_type !== item.product_type
  const quantityChanged = !item.added && item.original_quantity !== item.quantity

  function undoField(patch: Partial<ItemInput>) {
    run(() => onSave({ ...toItemInput(item), ...patch }))
  }

  return (
    <article
      className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition ${
        item.excluded ? 'border-dashed border-ink-300 opacity-70' : 'border-ink-200/80'
      }`}
    >
      <div className="flex items-start gap-3 px-4 py-3.5">
        <button
          type="button"
          onClick={() => run(() => onReview(!item.reviewed))}
          disabled={!editable || busy}
          title={item.reviewed ? 'Reviewed — click to unmark' : 'Mark as reviewed'}
          aria-pressed={item.reviewed}
          className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border transition disabled:cursor-default ${
            item.reviewed
              ? 'border-emerald-500 bg-emerald-500 text-white'
              : 'border-ink-300 bg-white text-transparent hover:border-emerald-400'
          }`}
        >
          <Check className="size-4" strokeWidth={3} />
        </button>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="flex min-w-0 flex-1 items-start gap-3 text-left"
        >
          <span className="mt-0.5 w-8 shrink-0 text-right text-sm tabular-nums text-ink-400">
            {item.index + 1}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-ink-900" title={item.product_name}>
              {item.product_name}
            </span>
            <span className="mt-0.5 block text-xs text-ink-500">
              {item.quantity !== null && <>Quantity {item.quantity.toLocaleString('en')} · </>}
              {typeLabel(item.product_type)} · {item.requirements.length} requirement
              {item.requirements.length === 1 ? '' : 's'}
            </span>
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              {item.excluded && <Tag className="bg-ink-100 text-ink-600 ring-ink-200"><Ban className="size-3" /> Excluded</Tag>}
              {item.added && <Tag className={EDITED}>Added by you</Tag>}
              {item.edited && <Tag className={EDITED}><Pencil className="size-3" /> Edited</Tag>}
              {item.type_hint && (
                <Tag className="bg-amber-50 text-amber-700 ring-amber-200">
                  <AlertTriangle className="size-3" /> Type may be wrong
                </Tag>
              )}
            </span>
          </span>
        </button>

        <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
          {item.match_status && <StatusBadge status={item.match_status} />}
          {item.matched_product && (
            <span className="max-w-48 truncate text-[11px] text-ink-500" title={item.matched_product}>
              {item.matched_product}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="mt-1 shrink-0 rounded p-0.5 text-ink-400 hover:bg-ink-100"
          aria-label={open ? 'Collapse' : 'Expand'}
        >
          <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && (
        <div className="border-t border-ink-100">
          {item.type_hint && (
            <p className="flex items-start gap-2 bg-amber-50/60 px-5 py-2.5 text-sm text-amber-800">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {item.type_hint}
            </p>
          )}

          {editing ? (
            <ItemForm
              initial={toItemInput(item)}
              productTypes={productTypes}
              parameters={parameters}
              submitLabel="Save changes"
              onSubmit={async (input) => {
                await onSave(input)
                setEditing(false)
              }}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <div className="space-y-3 px-5 py-4 text-sm">
              {(nameChanged || typeChanged || quantityChanged) && (
                <ul className="space-y-1 rounded-lg bg-violet-50/50 px-3 py-2 text-xs text-ink-600">
                  {nameChanged && (
                    <li>
                      Originally read as: “{item.original_name}”{' '}
                      {editable && <UndoLink onClick={() => undoField({ product_name: item.original_name! })} />}
                    </li>
                  )}
                  {quantityChanged && (
                    <li>
                      Quantity originally read: {item.original_quantity ?? 'none'}{' '}
                      {editable && <UndoLink onClick={() => undoField({ quantity: item.original_quantity })} />}
                    </li>
                  )}
                  {typeChanged && (
                    <li>
                      Type originally read: {typeLabel(item.original_type)}{' '}
                      {editable && <UndoLink onClick={() => undoField({ product_type: item.original_type })} />}
                    </li>
                  )}
                </ul>
              )}

              {item.requirements.length === 0 && item.removed_requirements.length === 0 ? (
                <p className="text-ink-500">The tender lists no technical requirements for this item.</p>
              ) : (
                <ul className="divide-y divide-ink-100">
                  {item.requirements.map((entry, position) => (
                    <li key={position} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-ink-900">{describeRequirement(entry.requirement)}</p>
                        {entry.requirement.original_requirement && (
                          <p className="text-xs text-ink-400">“{entry.requirement.original_requirement}”</p>
                        )}
                        {entry.original && (
                          <p className="text-xs text-violet-700">
                            Originally read as: {describeRequirement(entry.original)}
                          </p>
                        )}
                      </div>
                      {entry.change === 'edited' && <Tag className={EDITED}>Edited</Tag>}
                      {entry.change === 'added' && !item.added && <Tag className={EDITED}>Added</Tag>}
                      {editable && entry.change === 'edited' && entry.original && (
                        <UndoLink
                          onClick={() => {
                            const input = toItemInput(item)
                            input.requirements[position] = toRequirementInput(entry.original!, entry.original_index)
                            run(() => onSave(input))
                          }}
                        />
                      )}
                      {editable && entry.change === 'added' && !item.added && (
                        <UndoLink
                          label="Remove"
                          onClick={() => {
                            const input = toItemInput(item)
                            input.requirements.splice(position, 1)
                            run(() => onSave(input))
                          }}
                        />
                      )}
                    </li>
                  ))}

                  {item.removed_requirements.map((removed) => (
                    <li key={`removed-${removed.original_index}`} className="flex items-start gap-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-ink-400 line-through">{describeRequirement(removed.requirement)}</p>
                        <p className="text-xs text-ink-400">Deleted by you</p>
                      </div>
                      {editable && (
                        <UndoLink
                          label="Restore"
                          onClick={() =>
                            run(() => onSave(restoreRequirement(item, removed.original_index, removed.requirement)))
                          }
                        />
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{error}</p>}

              {editable && (
                <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    disabled={busy || item.excluded}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-ink-900 px-3 py-1.5 font-medium text-white transition hover:bg-ink-800 disabled:opacity-40"
                  >
                    <Pencil className="size-3.5" />
                    Edit
                  </button>
                  {item.edited && (
                    <button
                      type="button"
                      onClick={() => run(onUndoAll)}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium text-ink-600 transition hover:bg-ink-100"
                    >
                      <RotateCcw className="size-3.5" />
                      Undo all my changes
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => run(() => onExclude(!item.excluded))}
                    disabled={busy}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium text-ink-600 transition hover:bg-ink-100"
                  >
                    {item.excluded ? <Undo2 className="size-3.5" /> : <Ban className="size-3.5" />}
                    {item.excluded ? 'Bring this item back' : 'Exclude this item'}
                  </button>
                  {busy && <Loader2 className="size-4 animate-spin text-ink-400" />}
                </div>
              )}

              {item.excluded && (
                <p className="text-xs text-ink-500">
                  Excluded items are left out of the matching and the report.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  )
}

function UndoLink({ onClick, label = 'Undo' }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-xs font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900"
    >
      {label}
    </button>
  )
}
