import { Fragment, useState } from 'react'
import { CheckCheck, PencilLine, Quote, UserCheck } from 'lucide-react'
import type { ProductSpecification, ProductSummary, RequirementCheck } from '../../types'
import { humanize } from '../../lib/format'
import { VERDICT_META } from '../../lib/matching'
import { SpecificationForm } from './SpecificationForm'

interface Props {
  checks: RequirementCheck[]
  product: ProductSummary
  editable: boolean
  onSaveSpecification: (specification: ProductSpecification) => Promise<void>
}

export function ChecksTable({ checks, product, editable, onSaveSpecification }: Props) {
  const [editing, setEditing] = useState<number | null>(null)

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] border-collapse text-sm">
        <thead>
          <tr className="border-y border-ink-200/70 bg-ink-50/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
            <th className="px-5 py-2.5">Requirement</th>
            <th className="px-3 py-2.5">The tender asks</th>
            <th className="px-3 py-2.5">Your product</th>
            <th className="px-5 py-2.5">Result</th>
          </tr>
        </thead>
        <tbody>
          {checks.map((check, index) => {
            const meta = VERDICT_META[check.verdict]
            const Icon = meta.icon

            return (
              <Fragment key={`${check.parameter}-${index}`}>
              <tr className={`border-b border-ink-100 align-top last:border-0 ${meta.row}`}>
                <td className="px-5 py-3 font-medium text-ink-900">
                  {humanize(check.parameter)}
                </td>

                <td className="px-3 py-3">
                  <p className="font-medium text-ink-900">{check.requirement_text}</p>
                  {check.original_requirement && (
                    <p className="mt-1 flex gap-1 text-xs leading-relaxed text-ink-400">
                      <Quote className="mt-0.5 size-3 shrink-0" />
                      {check.original_requirement}
                    </p>
                  )}
                </td>

                <td className="px-3 py-3">
                  {check.product_value_text ? (
                    <>
                      <span className="font-medium text-ink-900">{check.product_value_text}</span>
                      {check.product_value_source === 'owner' && (
                        <span className="mt-0.5 flex items-center gap-1 text-[11px] text-brand-700">
                          <UserCheck className="size-3" />
                          Confirmed by you
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-ink-400">Not in catalog</span>
                  )}
                </td>

                <td className="px-5 py-3">
                  <p className={`flex items-center gap-1.5 font-semibold ${meta.text}`}>
                    <Icon className="size-4 shrink-0" />
                    {meta.label}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{check.reason}</p>
                  {editable && editing !== index &&
                    (check.verdict === 'to_verify' || check.product_value_source === 'owner') && (
                    <button
                      type="button"
                      onClick={() => setEditing(index)}
                      className="mt-2 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-700 shadow-sm transition hover:border-brand-300 hover:text-brand-700"
                    >
                      {check.verdict === 'to_verify' ? (
                        <>
                          <CheckCheck className="size-3.5" />
                          Mark as met
                        </>
                      ) : (
                        <>
                          <PencilLine className="size-3.5" />
                          Change my value
                        </>
                      )}
                    </button>
                  )}
                </td>
              </tr>
              {editing === index && (
                <tr className="border-b border-ink-100">
                  <td colSpan={4} className="px-5 py-3">
                    <SpecificationForm
                      check={check}
                      product={product}
                      onCancel={() => setEditing(null)}
                      onSave={async (specification) => {
                        await onSaveSpecification(specification)
                        setEditing(null)
                      }}
                    />
                  </td>
                </tr>
              )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
