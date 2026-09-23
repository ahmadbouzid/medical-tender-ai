import { useState } from 'react'
import { Check, Loader2, UserPen } from 'lucide-react'
import type { DecisionReport, DecisionVerdict } from '../../types'
import { DECISION_META, VERDICT_ORDER } from '../../lib/report'

interface Props {
  report: DecisionReport
  editable: boolean
  onSave: (verdict: DecisionVerdict | null, note: string) => Promise<void>
}

export function OwnerDecisionPanel({ report, editable, onSave }: Props) {
  const [verdict, setVerdict] = useState<DecisionVerdict>(report.verdict)
  const [note, setNote] = useState(report.owner.note)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const dirty = verdict !== report.verdict || note.trim() !== report.owner.note

  async function save() {
    setSaving(true)
    setError(null)
    try {
      // Picking the rules' own verdict removes the override.
      await onSave(verdict === report.rule_verdict ? null : verdict, note)
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2500)
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded-2xl border border-ink-200/80 bg-white p-5 print:hidden">
      <div className="flex items-center gap-2 text-sm font-semibold text-ink-900">
        <UserPen className="size-4 text-brand-600" />
        Your decision
      </div>
      <p className="mt-1 text-sm text-ink-500">
        You know things the rules don’t — stock, delivery times, the buyer. You can change the
        verdict; the report will show that you changed it, next to what the rules say.
      </p>

      {!editable && (
        <p className="mt-3 rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-500">
          This is an example tender and can't be changed. Upload one of your tenders to record your decision.
        </p>
      )}

      <fieldset disabled={!editable || saving} className="mt-4 space-y-4">
        <div className="grid gap-2 sm:grid-cols-3">
          {VERDICT_ORDER.map((option) => {
            const meta = DECISION_META[option]
            const selected = verdict === option
            return (
              <label
                key={option}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition has-disabled:cursor-not-allowed ${
                  selected
                    ? 'border-ink-900 bg-ink-50 font-medium text-ink-900'
                    : 'border-ink-200 text-ink-600 hover:border-ink-300'
                }`}
              >
                <input
                  type="radio"
                  name="verdict"
                  value={option}
                  checked={selected}
                  onChange={() => setVerdict(option)}
                  className="sr-only"
                />
                <span className={`size-2.5 shrink-0 rounded-full ${meta.dot}`} />
                <span className="flex-1">{meta.label}</span>
                {option === report.rule_verdict && (
                  <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[11px] font-medium text-ink-500">
                    rules
                  </span>
                )}
              </label>
            )
          })}
        </div>

        <label className="block">
          <span className="text-sm font-medium text-ink-700">Note for the report</span>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="e.g. Megafix stock arrives in March — confirm delivery dates before bidding."
            className="mt-1.5 w-full resize-y rounded-xl border border-ink-200 px-3 py-2 text-sm text-ink-900 outline-none transition placeholder:text-ink-400 focus:border-brand-400 focus:ring-2 focus:ring-brand-100 disabled:bg-ink-50"
          />
        </label>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={!dirty}
            className="inline-flex items-center gap-2 rounded-lg bg-ink-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-ink-800 disabled:opacity-40"
          >
            {saving && <Loader2 className="size-4 animate-spin" />}
            Save decision
          </button>
          {saved && (
            <span className="inline-flex items-center gap-1 text-sm text-emerald-700">
              <Check className="size-4" /> Saved
            </span>
          )}
          {error && <span className="text-sm text-red-700">{error}</span>}
        </div>
      </fieldset>
    </section>
  )
}
