import { FileCheck2, Hash } from 'lucide-react'
import type { Job } from '../types'

export function TenderHeader({ job }: { job: Job }) {
  const tender = job.result!.tender

  return (
    <div className="rounded-2xl border border-ink-200/80 bg-gradient-to-br from-ink-900 to-ink-800 p-6 text-white shadow-lg shadow-ink-900/10">
      <div className="flex items-center gap-2 text-xs font-medium text-brand-300">
        <FileCheck2 className="size-3.5" />
        Schema-validated extraction
      </div>

      <h2 className="mt-2.5 text-xl font-semibold leading-snug tracking-tight">
        {tender.title ?? 'Untitled tender'}
      </h2>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-ink-300">
        {tender.reference && (
          <span className="inline-flex items-center gap-1.5">
            <Hash className="size-3.5" />
            <span className="font-mono text-[13px]">{tender.reference}</span>
          </span>
        )}
        <span className="truncate">{job.filename}</span>
      </div>
    </div>
  )
}
