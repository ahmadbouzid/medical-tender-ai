import type { MatchStatus } from '../../types'
import { STATUS_META } from '../../lib/matching'

export function StatusBadge({ status }: { status: MatchStatus }) {
  const meta = STATUS_META[status]
  const Icon = meta.icon

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${meta.badge}`}
    >
      <Icon className="size-3.5" />
      {meta.label}
    </span>
  )
}
