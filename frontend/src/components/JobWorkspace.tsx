import { useState } from 'react'
import { FileText, ListChecks, PackageSearch } from 'lucide-react'
import type { Job } from '../types'
import { EditorView } from './editor/EditorView'
import { MatchingView } from './matching/MatchingView'
import { ReportView } from './report/ReportView'
import { TenderHeader } from './TenderHeader'

const TABS = [
  { id: 'requirements', label: 'Tender requirements', icon: ListChecks },
  { id: 'matching', label: 'Product matching', icon: PackageSearch },
  { id: 'report', label: 'Report', icon: FileText },
] as const

type TabId = (typeof TABS)[number]['id']

interface Props {
  job: Job
  onWideChange: (wide: boolean) => void
}

export function JobWorkspace({ job, onWideChange }: Props) {
  const [tab, setTab] = useState<TabId>('requirements')

  return (
    <div className="animate-rise space-y-5">
      <div className="print:hidden">
        <TenderHeader job={job} />
      </div>

      <nav className="flex gap-1 rounded-xl border border-ink-200/80 bg-white p-1 print:hidden" role="tablist">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition ${
              tab === id
                ? 'bg-ink-900 text-white shadow-sm'
                : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900'
            }`}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </nav>

      {tab === 'requirements' && <EditorView job={job} onWideChange={onWideChange} />}
      {tab === 'matching' && <MatchingView job={job} />}
      {tab === 'report' && <ReportView job={job} />}
    </div>
  )
}
