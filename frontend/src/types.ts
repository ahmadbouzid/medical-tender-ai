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
