import type { LucideIcon } from 'lucide-react'
import { CheckCircle2, CircleHelp, MinusCircle, XCircle } from 'lucide-react'
import type { MatchStatus, Verdict } from '../types'

export const STATUS_ORDER: MatchStatus[] = [
  'compliant',
  'to_verify',
  'not_compliant',
  'no_match',
]

export const STATUS_META: Record<
  MatchStatus,
  {
    label: string
    explanation: string
    icon: LucideIcon
    badge: string
    bar: string
    text: string
  }
> = {
  compliant: {
    label: 'Compliant',
    explanation: 'Every requirement is met by your product.',
    icon: CheckCircle2,
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    bar: 'bg-emerald-500',
    text: 'text-emerald-600',
  },
  to_verify: {
    label: 'To verify',
    explanation:
      'Nothing fails, but some requirements cannot be confirmed from your catalog.',
    icon: CircleHelp,
    badge: 'bg-amber-50 text-amber-700 ring-amber-200',
    bar: 'bg-amber-400',
    text: 'text-amber-600',
  },
  not_compliant: {
    label: 'Not compliant',
    explanation:
      'At least one requirement fails. The committee would reject this offer.',
    icon: XCircle,
    badge: 'bg-red-50 text-red-700 ring-red-200',
    bar: 'bg-red-500',
    text: 'text-red-600',
  },
  no_match: {
    label: 'No match',
    explanation: 'No product in your catalog has a similar name.',
    icon: MinusCircle,
    badge: 'bg-ink-100 text-ink-600 ring-ink-200',
    bar: 'bg-ink-300',
    text: 'text-ink-400',
  },
}

export const VERDICT_META: Record<
  Verdict,
  { label: string; icon: LucideIcon; text: string; row: string }
> = {
  met: {
    label: 'Met',
    icon: CheckCircle2,
    text: 'text-emerald-700',
    row: '',
  },
  to_verify: {
    label: 'Check',
    icon: CircleHelp,
    text: 'text-amber-700',
    row: 'bg-amber-50/40',
  },
  not_met: {
    label: 'Not met',
    icon: XCircle,
    text: 'text-red-700',
    row: 'bg-red-50/50',
  },
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

export function countryName(code: string | null): string | null {
  if (!code) return null
  try {
    return regionNames.of(code) ?? code
  } catch {
    return code
  }
}
