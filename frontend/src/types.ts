export type RequirementType =
  | 'numeric_minimum'
  | 'numeric_maximum'
  | 'numeric_exact'
  | 'numeric_range'
  | 'boolean'
  | 'categorical'

export interface TechnicalRequirement {
  parameter: string
  requirement_type: RequirementType
  operator: '>=' | '<=' | '=' | null
  value: number | boolean | string | null
  min_value: number | null
  max_value: number | null
  unit: string | null
  original_requirement: string | null
}

export interface Product {
  product_name: string
  quantity: number | null
  technical_requirements: TechnicalRequirement[]
}

export interface Tender {
  title: string | null
  reference: string | null
}

export interface TenderExtraction {
  tender: Tender
  products: Product[]
}

export type JobStatus = 'pending' | 'running' | 'succeeded' | 'failed'

export interface Job {
  id: string
  filename: string
  status: JobStatus
  created_at: string
  finished_at: string | null
  error: string | null
  result: TenderExtraction | null
}

export interface JobSummary {
  id: string
  filename: string
  status: JobStatus
  created_at: string
  finished_at: string | null
  error: string | null
  product_count: number
  requirement_count: number
}

export interface Health {
  status: string
  gemini_configured: boolean
  sample_available: boolean
}

export type MatchStatus = 'compliant' | 'to_verify' | 'not_compliant' | 'no_match'

export type Verdict = 'met' | 'not_met' | 'to_verify'

export interface ProductSummary {
  key: string
  designation: string
  product_type: string
  brand: string | null
  origin_country: string | null
  category: string
}

export interface RequirementCheck {
  parameter: string
  requirement_type: RequirementType
  required_value: number | boolean | string | null
  required_min: number | null
  required_max: number | null
  required_unit: string | null
  requirement_text: string
  original_requirement: string | null
  product_attribute: string | null
  product_value_text: string | null
  product_value_source: string | null
  verdict: Verdict
  reason: string
}

export interface Candidate {
  product: ProductSummary
  similarity: number
  penalties: string[]
  requirements_met: number
  requirements_failed: number
}

export interface ItemMatch {
  index: number
  product_name: string
  product_type: string | null
  quantity: number | null
  status: MatchStatus
  requirements_met: number
  requirements_total: number
  product: ProductSummary | null
  similarity: number | null
  chosen_by: 'auto' | 'owner'
  confirmed_by_owner: boolean
  candidates: Candidate[]
  checks: RequirementCheck[]
  note: string | null
}

export interface CoverageSummary {
  total: number
  compliant: number
  to_verify: number
  not_compliant: number
  no_match: number
  confirmed_percent: number
  to_verify_percent: number
  potential_percent: number
}

export interface MatchingReport {
  summary: CoverageSummary
  items: ItemMatch[]
}

/** A value the owner confirms for one of their products. */
export interface ProductSpecification {
  name: string
  value?: number | boolean | string | null
  min?: number | null
  max?: number | null
  unit?: string | null
}

export type DecisionVerdict = 'recommended' | 'bid_after_checks' | 'not_recommended'

export interface DecisionFigures {
  tender_lines: number
  in_catalog: number
  compliant: number
  to_verify: number
  not_compliant: number
  outside_catalog: number
  confirmed_percent: number
  possible_percent: number
}

export interface DecisionRule {
  verdict: DecisionVerdict
  condition: string
  actual: string
  passed: boolean
}

export interface OwnerDecision {
  verdict: DecisionVerdict | null
  rule_verdict_at_override: DecisionVerdict | null
  note: string
  updated_at: string | null
}

export interface DecisionReport {
  rule_verdict: DecisionVerdict
  verdict: DecisionVerdict
  overridden: boolean
  rules_changed_since_override: boolean
  summary: string
  figures: DecisionFigures
  thresholds: {
    recommended_confirmed_percent: number
    bid_after_checks_possible_percent: number
    min_biddable_lines: number
  }
  rules: DecisionRule[]
  owner: OwnerDecision
  matching: MatchingReport
}

export type RequirementChange = 'added' | 'edited'

export interface RequirementView {
  original_index: number | null
  change: RequirementChange | null
  requirement: TechnicalRequirement
  original: TechnicalRequirement | null
}

export interface EditorItem {
  index: number
  added: boolean
  edited: boolean
  excluded: boolean
  reviewed: boolean
  product_name: string
  product_type: string | null
  quantity: number | null
  original_name: string | null
  original_type: string | null
  original_quantity: number | null
  requirements: RequirementView[]
  removed_requirements: { original_index: number; requirement: TechnicalRequirement }[]
  match_status: MatchStatus | null
  matched_product: string | null
  type_hint: string | null
  in_catalog: boolean
}

export interface EditorSummary {
  total: number
  reviewed: number
  in_catalog: number
  in_catalog_reviewed: number
  edited: number
  added: number
  excluded: number
  requirement_changes: number
}

export interface EditorState {
  items: EditorItem[]
  summary: EditorSummary
  product_types: string[]
  parameters: string[]
  pdf_available: boolean
  editable: boolean
}

/** A requirement as sent to the editor API; the operator follows from the type. */
export interface RequirementInput {
  original_index: number | null
  parameter: string
  requirement_type: RequirementType
  value: number | boolean | string | null
  min_value: number | null
  max_value: number | null
  unit: string | null
  original_requirement: string | null
}

export interface ItemInput {
  product_name: string
  product_type: string | null
  quantity: number | null
  requirements: RequirementInput[]
}
