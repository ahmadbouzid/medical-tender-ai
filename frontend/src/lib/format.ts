import type { RequirementType, TechnicalRequirement } from '../types'

/** JSON floats such as 2.0 arrive as the number 2, so plain String is enough. */
export function formatNumber(value: number): string {
  return String(value)
}

/** Human-readable rendering of a requirement's constraint. */
export function formatValue(requirement: TechnicalRequirement): string {
  const unit = requirement.unit ? ` ${requirement.unit}` : ''

  switch (requirement.requirement_type) {
    case 'numeric_minimum':
      return `≥ ${formatNumber(requirement.value as number)}${unit}`

    case 'numeric_maximum':
      return `≤ ${formatNumber(requirement.value as number)}${unit}`

    case 'numeric_exact':
      return `${formatNumber(requirement.value as number)}${unit}`

    case 'numeric_range':
      return `${formatNumber(requirement.min_value ?? 0)} – ${formatNumber(
        requirement.max_value ?? 0,
      )}${unit}`

    case 'boolean':
      return requirement.value ? 'Required' : 'Not required'

    default:
      return String(requirement.value ?? '—')
  }
}

/** Turn snake_case parameter names into readable labels. */
export function humanize(parameter: string): string {
  return parameter
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export const TYPE_META: Record<
  RequirementType,
  { label: string; short: string; classes: string; dot: string }
> = {
  numeric_minimum: {
    label: 'Minimum',
    short: '≥',
    classes: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  numeric_maximum: {
    label: 'Maximum',
    short: '≤',
    classes: 'bg-amber-50 text-amber-700 ring-amber-200',
    dot: 'bg-amber-500',
  },
  numeric_exact: {
    label: 'Exact',
    short: '=',
    classes: 'bg-blue-50 text-blue-700 ring-blue-200',
    dot: 'bg-blue-500',
  },
  numeric_range: {
    label: 'Range',
    short: '↔',
    classes: 'bg-violet-50 text-violet-700 ring-violet-200',
    dot: 'bg-violet-500',
  },
  boolean: {
    label: 'Boolean',
    short: '✓',
    classes: 'bg-brand-50 text-brand-700 ring-brand-200',
    dot: 'bg-brand-500',
  },
  categorical: {
    label: 'Descriptive',
    short: '¶',
    classes: 'bg-ink-100 text-ink-700 ring-ink-200',
    dot: 'bg-ink-400',
  },
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
