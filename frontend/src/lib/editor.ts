import type {
  EditorItem,
  ItemInput,
  RequirementInput,
  RequirementType,
  TechnicalRequirement,
} from '../types'
import { humanize } from './format'

/** Requirement kinds in the owner's words. */
export const KIND_LABELS: Record<RequirementType, string> = {
  numeric_minimum: 'At least',
  numeric_maximum: 'At most',
  numeric_exact: 'Exactly',
  numeric_range: 'Between',
  boolean: 'Yes / No',
  categorical: 'Description',
}

export const KINDS = Object.keys(KIND_LABELS) as RequirementType[]

export function isNumericKind(kind: RequirementType): boolean {
  return kind.startsWith('numeric')
}

/** "At least 5 mm", "Latex free: yes", "Size: medium". */
export function describeRequirement(requirement: TechnicalRequirement): string {
  const unit = requirement.unit ? ` ${requirement.unit}` : ''
  const label = humanize(requirement.parameter)

  switch (requirement.requirement_type) {
    case 'numeric_minimum':
      return `${label}: at least ${requirement.value}${unit}`
    case 'numeric_maximum':
      return `${label}: at most ${requirement.value}${unit}`
    case 'numeric_exact':
      return `${label}: ${requirement.value}${unit}`
    case 'numeric_range':
      return `${label}: ${requirement.min_value} to ${requirement.max_value}${unit}`
    case 'boolean':
      return `${label}: ${requirement.value ? 'yes' : 'no'}`
    default:
      return `${label}: ${requirement.value ?? '—'}`
  }
}

export function toRequirementInput(
  requirement: TechnicalRequirement,
  originalIndex: number | null,
): RequirementInput {
  return {
    original_index: originalIndex,
    parameter: requirement.parameter,
    requirement_type: requirement.requirement_type,
    value: requirement.value,
    min_value: requirement.min_value,
    max_value: requirement.max_value,
    unit: requirement.unit,
    original_requirement: requirement.original_requirement,
  }
}

/** The item as it currently stands, ready to be changed and sent back. */
export function toItemInput(item: EditorItem): ItemInput {
  return {
    product_name: item.product_name,
    product_type: item.product_type,
    quantity: item.quantity,
    requirements: item.requirements.map((entry) =>
      toRequirementInput(entry.requirement, entry.original_index),
    ),
  }
}

/** Put a requirement Gemini extracted back at its original position. */
export function restoreRequirement(
  item: EditorItem,
  originalIndex: number,
  requirement: TechnicalRequirement,
): ItemInput {
  const input = toItemInput(item)
  const at = input.requirements.findIndex(
    (entry) => entry.original_index !== null && entry.original_index > originalIndex,
  )
  const restored = toRequirementInput(requirement, originalIndex)

  if (at === -1) input.requirements.push(restored)
  else input.requirements.splice(at, 0, restored)

  return input
}
