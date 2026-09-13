import { FileSearch, ShieldCheck, Table2 } from 'lucide-react'

const POINTS = [
  {
    icon: FileSearch,
    title: 'Reads the tender as a document',
    body: 'The PDF is passed to Gemini directly, so tables and layout survive instead of being flattened into text.',
  },
  {
    icon: Table2,
    title: 'Produces typed requirements',
    body: 'Every requirement is classified as a minimum, maximum, exact value, range, boolean or descriptive specification.',
  },
  {
    icon: ShieldCheck,
    title: 'Rejects malformed output',
    body: 'A Pydantic model enforces each type — a range without bounds or a minimum without ">=" never reaches the screen.',
  },
]

export function EmptyState() {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {POINTS.map(({ icon: Icon, title, body }) => (
        <div
          key={title}
          className="rounded-2xl border border-ink-200/70 bg-white/70 p-5"
        >
          <div className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
            <Icon className="size-4.5" strokeWidth={1.9} />
          </div>
          <h3 className="mt-3.5 text-sm font-semibold text-ink-900">{title}</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-500">{body}</p>
        </div>
      ))}
    </div>
  )
}
