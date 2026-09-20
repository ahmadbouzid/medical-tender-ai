import type { LucideIcon } from 'lucide-react'
import { CircleAlert, CircleCheckBig, CircleX } from 'lucide-react'
import type { DecisionVerdict } from '../types'

export const VERDICT_ORDER: DecisionVerdict[] = [
  'recommended',
  'bid_after_checks',
  'not_recommended',
]

export const DECISION_META: Record<
  DecisionVerdict,
  {
    label: string
    explanation: string
    icon: LucideIcon
    card: string
    accent: string
    dot: string
  }
> = {
  recommended: {
    label: 'Recommended to bid',
    explanation: 'Your products meet the requirements of this tender.',
    icon: CircleCheckBig,
    card: 'border-emerald-200 bg-emerald-50',
    accent: 'text-emerald-700',
    dot: 'bg-emerald-500',
  },
  bid_after_checks: {
    label: 'Bid after checks',
    explanation: 'Worth bidding, once the open points below are checked or fixed.',
    icon: CircleAlert,
    card: 'border-amber-200 bg-amber-50',
    accent: 'text-amber-700',
    dot: 'bg-amber-400',
  },
  not_recommended: {
    label: 'Not recommended',
    explanation: 'Too few of your products meet the requirements of this tender.',
    icon: CircleX,
    card: 'border-red-200 bg-red-50',
    accent: 'text-red-700',
    dot: 'bg-red-500',
  },
}

export function lines(count: number): string {
  return `${count.toLocaleString('en')} line${count === 1 ? '' : 's'}`
}
