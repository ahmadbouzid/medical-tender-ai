import { useState } from 'react'
import { BookOpen, ChevronDown } from 'lucide-react'
import { STATUS_META, STATUS_ORDER } from '../../lib/matching'

const CHECK_RULES = [
  'An item only matches products of the same type (e.g. "nasal oxygen cannula"), so synonyms like Ambu / BAVU are recognised and look-alike names never mix.',
  '"At least" and "at most" values are compared after converting units (mm, cm, m · g, kg · ml, L).',
  '"Exactly" values must be equal — with ±10% allowed only when the tender says "approx." or "environ".',
  'Yes/no requirements must match. Written descriptions pass only when they clearly say the same thing.',
  'A specification missing from your catalog is marked "To verify", never counted as a failure.',
  'When the tender lists no requirements, the item is compliant only if the names are at least 90% identical.',
  'For sizes like 40×50 cm, the length is always the longer side, whatever order the tender uses.',
  'You can confirm a "To verify" item or requirement yourself. Values you confirm are saved to the product and reused in future tenders.',
  'Sizes and variants in the name must agree: "sachet de 5" never matches "sachet de 10", "medium" never matches "large".',
]

export function RulesPanel() {
  const [open, setOpen] = useState(false)

  return (
    <div className="rounded-2xl border border-ink-200/80 bg-white">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 px-5 py-3.5 text-left text-sm font-medium text-ink-700"
      >
        <BookOpen className="size-4 text-brand-600" />
        How are these results decided?
        <ChevronDown
          className={`ml-auto size-4 text-ink-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="grid gap-6 border-t border-ink-100 px-5 py-4 text-sm md:grid-cols-2">
          <div>
            <p className="mb-2 font-semibold text-ink-900">Item status</p>
            <ul className="space-y-2">
              {STATUS_ORDER.map((status) => {
                const meta = STATUS_META[status]
                const Icon = meta.icon
                return (
                  <li key={status} className="flex gap-2 text-ink-600">
                    <Icon className={`mt-0.5 size-4 shrink-0 ${meta.text}`} />
                    <span>
                      <span className="font-medium text-ink-900">{meta.label}:</span>{' '}
                      {meta.explanation}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
          <div>
            <p className="mb-2 font-semibold text-ink-900">Requirement checks</p>
            <ul className="list-disc space-y-2 pl-4 text-ink-600 marker:text-ink-300">
              {CHECK_RULES.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-400">
              These are fixed rules: the same tender always gives the same result.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
