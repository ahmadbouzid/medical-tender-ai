import { Activity, Github, Stethoscope } from 'lucide-react'
import type { Health } from '../types'

interface Props {
  health: Health | null
}

export function Header({ health }: Props) {
  const live = health?.gemini_configured

  return (
    <header className="sticky top-0 z-30 border-b border-ink-200/70 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-6 py-3.5">
        <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/25">
          <Stethoscope className="size-5" strokeWidth={2.2} />
        </div>

        <div className="min-w-0">
          <h1 className="truncate text-[15px] font-semibold tracking-tight text-ink-900">
            Medical Tender AI
          </h1>
          <p className="truncate text-xs text-ink-500">
            LLM-based extraction of technical requirements from tender documents
          </p>
        </div>

        <div className="ml-auto flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
              live
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                : 'bg-amber-50 text-amber-700 ring-amber-200'
            }`}
            title={
              live
                ? 'GEMINI_API_KEY is configured — live extraction enabled'
                : 'No GEMINI_API_KEY found — sample mode only'
            }
          >
            <Activity className="size-3.5" />
            {live ? 'Extraction online' : 'Sample mode'}
          </span>

          <a
            href="https://github.com"
            target="_blank"
            rel="noreferrer"
            className="hidden rounded-lg p-2 text-ink-400 transition hover:bg-ink-100 hover:text-ink-700 sm:block"
            aria-label="Repository"
          >
            <Github className="size-4" />
          </a>
        </div>
      </div>
    </header>
  )
}
