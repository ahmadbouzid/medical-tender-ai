import { Quote } from 'lucide-react'
import type { TechnicalRequirement } from '../types'
import { TYPE_META, formatValue, humanize } from '../lib/format'

interface Props {
  requirements: TechnicalRequirement[]
  query: string
}

function Highlight({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>

  const index = text.toLowerCase().indexOf(query.toLowerCase())
  if (index === -1) return <>{text}</>

  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded bg-brand-100 px-0.5 text-brand-900">
        {text.slice(index, index + query.length)}
      </mark>
      {text.slice(index + query.length)}
    </>
  )
}

export function RequirementTable({ requirements, query }: Props) {
  if (requirements.length === 0) {
    return (
      <p className="px-5 py-6 text-sm text-ink-500">
        No requirement matches “{query}”.
      </p>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="border-y border-ink-200/70 bg-ink-50/60 text-left">
            <th className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-ink-500">
              Parameter
            </th>
            <th className="w-32 px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-ink-500">
              Type
            </th>
            <th className="w-52 px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-ink-500">
              Requirement
            </th>
            <th className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-ink-500">
              Source wording
            </th>
          </tr>
        </thead>

        <tbody>
          {requirements.map((requirement, index) => {
            const meta = TYPE_META[requirement.requirement_type]

            return (
              <tr
                key={`${requirement.parameter}-${index}`}
                className="border-b border-ink-100 align-top transition last:border-0 hover:bg-brand-50/40"
              >
                <td className="px-5 py-3">
                  <p className="font-medium text-ink-900">
                    <Highlight
                      text={humanize(requirement.parameter)}
                      query={query}
                    />
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-ink-400">
                    {requirement.parameter}
                  </p>
                </td>

                <td className="px-3 py-3">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${meta.classes}`}
                  >
                    <span className="font-mono">{meta.short}</span>
                    {meta.label}
                  </span>
                </td>

                <td className="px-3 py-3">
                  <span className="font-mono text-[13px] font-medium text-ink-900">
                    {formatValue(requirement)}
                  </span>
                </td>

                <td className="px-5 py-3">
                  {requirement.original_requirement ? (
                    <span className="flex gap-1.5 text-[13px] leading-relaxed text-ink-500">
                      <Quote className="mt-0.5 size-3 shrink-0 text-ink-300" />
                      <Highlight
                        text={requirement.original_requirement}
                        query={query}
                      />
                    </span>
                  ) : (
                    <span className="text-ink-300">—</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
