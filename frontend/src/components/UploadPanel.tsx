import { useRef, useState } from 'react'
import { FileText, Loader2, Sparkles, UploadCloud } from 'lucide-react'

interface Props {
  onUpload: (file: File) => void
  onSample: () => void
  busy: boolean
  disabled: boolean
  /** Narrow variant shown in the sidebar once a result is on screen. */
  compact?: boolean
}

export function UploadPanel({
  onUpload,
  onSample,
  busy,
  disabled,
  compact = false,
}: Props) {
  const [dragging, setDragging] = useState(false)
  const [rejected, setRejected] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  function accept(file: File | undefined) {
    if (!file) return

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setRejected(`${file.name} is not a PDF.`)
      return
    }

    setRejected(null)
    onUpload(file)
  }

  return (
    <section className="animate-rise">
      <div
        onDragOver={(event) => {
          event.preventDefault()
          if (!busy) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          if (!busy) accept(event.dataTransfer.files[0])
        }}
        className={`relative overflow-hidden rounded-2xl border-2 border-dashed bg-white text-center transition ${
          compact ? 'p-5' : 'p-10'
        } ${
          dragging
            ? 'border-brand-500 bg-brand-50/60 shadow-lg shadow-brand-600/10'
            : 'border-ink-200 hover:border-ink-300'
        } ${busy ? 'pointer-events-none opacity-70' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={(event) => accept(event.target.files?.[0])}
        />

        <div
          className={`mx-auto mb-4 flex items-center justify-center rounded-2xl transition ${
            compact ? 'size-10' : 'size-14'
          } ${
            dragging
              ? 'bg-brand-500 text-white'
              : 'bg-ink-100 text-ink-500'
          }`}
        >
          {busy ? (
            <Loader2 className={`${compact ? 'size-5' : 'size-6'} animate-spin`} />
          ) : (
            <UploadCloud className={compact ? 'size-5' : 'size-6'} strokeWidth={2} />
          )}
        </div>

        <h2
          className={`font-semibold text-ink-900 ${
            compact ? 'text-sm' : 'text-base'
          }`}
        >
          {busy ? 'Extracting requirements…' : 'Drop a tender PDF here'}
        </h2>

        <p
          className={`mx-auto mt-1.5 max-w-md text-ink-500 ${
            compact ? 'hidden' : 'text-sm'
          }`}
        >
          {busy
            ? 'The document is being read and every technical requirement validated against the schema. This usually takes under a minute.'
            : 'The document is sent to Gemini, which returns structured products and technical requirements validated by a strict Pydantic schema.'}
        </p>

        <div
          className={`flex flex-wrap items-center justify-center gap-2 ${
            compact ? 'mt-4' : 'mt-6 gap-3'
          }`}
        >
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy || disabled}
            className="inline-flex items-center gap-2 rounded-xl bg-ink-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FileText className="size-4" />
            Choose a PDF
          </button>

          <button
            type="button"
            onClick={onSample}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-medium text-ink-700 transition hover:border-ink-300 hover:bg-ink-50 disabled:opacity-40"
          >
            <Sparkles className="size-4 text-brand-500" />
            Load sample extraction
          </button>
        </div>

        {rejected && (
          <p className="mt-4 text-sm font-medium text-red-600">{rejected}</p>
        )}

        {disabled && !busy && (
          <p className="mt-4 text-xs text-amber-700">
            No <code className="font-mono">GEMINI_API_KEY</code> configured —
            uploads are disabled, but the sample extraction still works.
          </p>
        )}
      </div>
    </section>
  )
}
