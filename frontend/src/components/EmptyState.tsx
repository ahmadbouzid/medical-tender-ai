import { FileSearch, ListChecks, PackageCheck } from 'lucide-react'

const POINTS = [
  {
    icon: FileSearch,
    title: 'Reads the tender for you',
    body: 'Upload the PDF as you received it.',
  },
  {
    icon: ListChecks,
    title: 'Lists what each item requires',
    body: 'Every item comes with its quantity and requirements, ready for you to check.',
  },
  {
    icon: PackageCheck,
    title: 'Compares with your products',
    body: 'Each line is checked against your catalog, with a clear recommendation: bid, check first, or skip.',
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
