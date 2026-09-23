import { useEffect, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'

const STEPS = [
  'Receiving the tender',
  'Reading the document',
  'Listing the items and their requirements',
  'Checking the results',
]

export function ProcessingState({ filename }: { filename: string }) {
  const [step, setStep] = useState(0)

  // The backend exposes no progress events, so the steps advance on a timer
  // purely to show the pipeline stages while the request is in flight.
  useEffect(() => {
    const timer = window.setInterval(
      () => setStep((value) => Math.min(value + 1, STEPS.length - 1)),
      2600,
    )
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="animate-rise rounded-2xl border border-ink-200/80 bg-white p-8 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
        Reading your tender
      </p>
      <h2 className="mt-1 truncate text-lg font-semibold tracking-tight text-ink-900">
        {filename}
      </h2>

      <ol className="mt-6 space-y-3">
        {STEPS.map((label, index) => (
          <li key={label} className="flex items-center gap-3 text-sm">
            <span
              className={`flex size-6 items-center justify-center rounded-full ring-1 ring-inset transition ${
                index < step
                  ? 'bg-emerald-50 text-emerald-600 ring-emerald-200'
                  : index === step
                    ? 'bg-brand-50 text-brand-600 ring-brand-200'
                    : 'bg-ink-50 text-ink-300 ring-ink-200'
              }`}
            >
              {index < step ? (
                <Check className="size-3.5" />
              ) : index === step ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <span className="size-1.5 rounded-full bg-current" />
              )}
            </span>

            <span
              className={
                index <= step ? 'text-ink-900' : 'text-ink-400'
              }
            >
              {label}
            </span>
          </li>
        ))}
      </ol>

      <div className="relative mt-6 h-1.5 overflow-hidden rounded-full bg-ink-100 shimmer" />

      <p className="mt-3 text-xs text-ink-500">
        Long tenders can take a few minutes. You can leave this page open.
      </p>
    </div>
  )
}
